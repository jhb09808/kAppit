-- Kapits: asking to connect, and the other person answering.
--
-- The table shipped in the baseline with a 'pending' default that nothing ever
-- moved off, because the client kept kapits in localStorage. This gives the row
-- its two verbs and, more importantly, gives the other person a say. Until now a
-- kapit was something you did TO someone; it is now something you ask of them.
--
-- A declined kapit is never shown to the sender as declined. my_kapits reports it
-- back to them as still pending. That is deliberate: a decline that announces
-- itself invites an argument, and the person who declined is the one we are
-- protecting. The decliner's own side simply stops showing the request.

-- 'declined' is new; the baseline check allowed only pending and accepted.
alter table kapits drop constraint if exists kapits_status_check;
alter table kapits add constraint kapits_status_check
  check (status in ('pending', 'accepted', 'declined'));

-- ---------- asking ----------
create or replace function send_kapit(p_person uuid)
  returns text
  language plpgsql security definer set search_path = public as $$
declare
  mine kapits%rowtype;
  theirs kapits%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  if p_person = auth.uid() then
    raise exception 'that one is you';
  end if;

  if not exists (select 1 from profiles where id = p_person) then
    raise exception 'that person no longer exists';
  end if;

  -- security definer skips the row policies, so the block is checked by hand
  if blocked_with(p_person) then
    raise exception 'that person is not available';
  end if;

  -- They asked first, so tapping kapit back is the answer, not a second request.
  -- A kapit you declined and then sent yourself is a change of mind: let it through.
  select * into theirs from kapits where user_id = p_person and kapit_id = auth.uid();
  if found then
    update kapits set status = 'accepted'
      where user_id = p_person and kapit_id = auth.uid();
    return 'accepted';
  end if;

  -- An existing row of your own wins, so tapping again cannot reset a decline.
  select * into mine from kapits where user_id = auth.uid() and kapit_id = p_person;
  if found then
    return case when mine.status = 'declined' then 'pending' else mine.status end;
  end if;

  insert into kapits (user_id, kapit_id, status) values (auth.uid(), p_person, 'pending');
  return 'pending';
end $$;

-- ---------- answering ----------
create or replace function decide_kapit(p_person uuid, p_accept boolean)
  returns text
  language plpgsql security definer set search_path = public as $$
declare
  r kapits%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select * into r from kapits where user_id = p_person and kapit_id = auth.uid();
  if not found then
    raise exception 'they have not asked you';
  end if;

  if r.status <> 'pending' then
    return r.status;
  end if;

  update kapits set status = case when p_accept then 'accepted' else 'declined' end
    where user_id = p_person and kapit_id = auth.uid();

  return case when p_accept then 'accepted' else 'declined' end;
end $$;

-- ---------- reading ----------

-- Every kapit that touches you, from your side. A view runs as its owner, so the
-- where clause is the gate rather than the row policy.
create or replace view my_kapits as
  select k.kapit_id as person_id,
         'out'::text as direction,
         case when k.status = 'declined' then 'pending' else k.status end as status
  from kapits k
  where k.user_id = auth.uid()
    and not blocked_with(k.kapit_id)
  union all
  select k.user_id as person_id,
         'in'::text as direction,
         k.status
  from kapits k
  where k.kapit_id = auth.uid()
    and k.status <> 'declined'
    and not blocked_with(k.user_id);

-- Who is waiting on you to answer.
create or replace view kapit_requests as
  select k.user_id as person_id, k.created_at,
         p.display_name, p.photo_url, p.region_ph
  from kapits k
  join profiles p on p.id = k.user_id
  where k.kapit_id = auth.uid()
    and k.status = 'pending'
    and not blocked_with(k.user_id)
  order by k.created_at;

-- ---------- blocking severs, in the database ----------
--
-- The client already undid these on a block, but a tie that only the client
-- forgets is still a tie: the row stays, and the next device to sync sees a
-- kapit with someone you blocked. The trigger makes the block do the work.
create or replace function sever_on_block()
  returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  delete from kapits
    where (user_id = new.user_id and kapit_id = new.blocked_user_id)
       or (user_id = new.blocked_user_id and kapit_id = new.user_id);

  -- a seat at the table of someone you just blocked, in either direction
  delete from rsvps r
    using events e
    where r.event_id = e.id
      and ((r.user_id = new.user_id and e.host_id = new.blocked_user_id)
        or (r.user_id = new.blocked_user_id and e.host_id = new.user_id));

  return new;
end $$;

drop trigger if exists blocks_sever on blocks;
create trigger blocks_sever after insert on blocks
  for each row execute function sever_on_block();

revoke execute on function send_kapit(uuid) from public, anon;
revoke execute on function decide_kapit(uuid, boolean) from public, anon;
grant execute on function send_kapit(uuid) to authenticated;
grant execute on function decide_kapit(uuid, boolean) to authenticated;
grant select on my_kapits, kapit_requests to authenticated;
