-- Blocking, reporting and the sabit list, from the client's side.
--
-- Most of this already existed server-side and the client simply never called
-- it: `blocks`, `reports` and their policies shipped in the baseline, and
-- `take_seat` has put people on the waitlist since the seats migration. What is
-- added here is the three things the screens could not do without.

-- ---------- who you blocked, by name ----------
--
-- public_profiles excludes anyone `blocked_with()` is true for, which is the
-- whole point of it, and it means a blocked person is invisible in every view
-- the client reads. So the Blocked screen could list ids and nothing else: no
-- name, no region, nothing to recognise them by. A list of UUIDs is not a list
-- you can undo a mistake from.
--
-- This view runs as its owner and so reads profiles past that filter. It only
-- ever returns people you blocked yourself, which you already know about, and
-- never the rows pointing at you.
create or replace view blocked_people as
  select b.blocked_user_id as person_id,
         b.created_at,
         p.display_name,
         p.photo_url,
         p.region_ph
  from blocks b
  join profiles p on p.id = b.blocked_user_id
  where b.user_id = auth.uid()
  order by b.created_at desc;

-- ---------- where you stand in the queue ----------
--
-- my_seats returned a status and nothing else, so someone on the waitlist was
-- told "you're on the sabit list" with no idea whether that meant next or
-- twelfth. The count is of people who joined before you, so the first person on
-- the list is place 1. Null for everyone not on a waitlist.
create or replace view my_seats as
  select r.event_id,
         r.status,
         case when r.status = 'sabit' then
           (select count(*) + 1
              from rsvps o
             where o.event_id = r.event_id
               and o.status = 'sabit'
               and o.created_at < r.created_at)
         end as place
  from rsvps r
  where r.user_id = auth.uid();

-- ---------- the host opening the queue ----------
--
-- The "events: host manages" policy already allows this as a plain update, but
-- a non-host's update matches no rows and succeeds silently, so the host sees a
-- toggle that moved and a list that did not open. This refuses out loud.
create or replace function set_sabit_open(p_event uuid, p_open boolean)
  returns boolean
  language plpgsql security definer set search_path = public as $$
declare
  ev events%rowtype;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;

  select * into ev from events where id = p_event;
  if not found then raise exception 'that table is gone'; end if;
  if ev.host_id <> auth.uid() then raise exception 'only the host decides'; end if;

  update events set sabit_open = p_open where id = p_event;
  return p_open;
end $$;

revoke execute on function set_sabit_open(uuid, boolean) from public, anon;
grant execute on function set_sabit_open(uuid, boolean) to authenticated;
grant select on blocked_people to authenticated;
