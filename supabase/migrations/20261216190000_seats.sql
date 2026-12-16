-- Taking a seat, and the host deciding who gets one.
--
-- rsvp_status already had four states and defaulted to 'pending', while the app
-- seated people instantly. This settles which is right, and the answer is: the
-- host chooses, per event, using the open_to_everyone column that already
-- exists.
--
--   open_to_everyone = true   a seat is confirmed on the spot
--   open_to_everyone = false  the request waits for the host
--
-- That distinction is not decoration. event_address() releases the address only
-- to confirmed guests, so auto-confirming hands a stranger the host's home.
-- Open suits a beach day; approval suits a meal at someone's house.

-- ---------- taking a seat ----------
create or replace function take_seat(p_event uuid)
  returns rsvp_status
  language plpgsql security definer set search_path = public as $$
declare
  ev events%rowtype;
  taken int;
  is_full boolean;
  result rsvp_status;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select * into ev from events where id = p_event;
  if not found then
    raise exception 'that event no longer exists';
  end if;

  if ev.host_id = auth.uid() then
    raise exception 'you are hosting this one';
  end if;

  -- security definer skips the row policies, so the block has to be checked here
  if blocked_with(ev.host_id) then
    raise exception 'that event is not available';
  end if;

  -- An existing row wins: a declined guest does not get to re-ask by tapping
  -- again, and a confirmed one does not lose their seat.
  select status into result from rsvps where user_id = auth.uid() and event_id = p_event;
  if found then
    return result;
  end if;

  select count(*) into taken from rsvps where event_id = p_event and status = 'confirmed';
  is_full := ev.seats_total is not null and taken >= ev.seats_total;

  if is_full then
    if ev.sabit_open then
      result := 'sabit';
    else
      raise exception 'this one is full';
    end if;
  elsif ev.open_to_everyone then
    result := 'confirmed';
  else
    result := 'pending';
  end if;

  insert into rsvps (user_id, event_id, status) values (auth.uid(), p_event, result);
  return result;
end $$;

-- ---------- the host deciding ----------
create or replace function decide_seat(p_rsvp uuid, p_accept boolean)
  returns rsvp_status
  language plpgsql security definer set search_path = public as $$
declare
  ev events%rowtype;
  r rsvps%rowtype;
  taken int;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select * into r from rsvps where id = p_rsvp;
  if not found then
    raise exception 'that request no longer exists';
  end if;

  select * into ev from events where id = r.event_id;
  if ev.host_id <> auth.uid() then
    raise exception 'only the host decides';
  end if;

  if not p_accept then
    update rsvps set status = 'declined' where id = p_rsvp;
    return 'declined';
  end if;

  select count(*) into taken from rsvps where event_id = r.event_id and status = 'confirmed';
  if ev.seats_total is not null and taken >= ev.seats_total then
    raise exception 'no seats left to give';
  end if;

  update rsvps set status = 'confirmed' where id = p_rsvp;
  return 'confirmed';
end $$;

-- ---------- reading ----------

-- Your own seats, one row per event you have asked about.
create or replace view my_seats as
  select event_id, status from rsvps where user_id = auth.uid();

-- Who is waiting on you. Never anyone else's requests: the where clause is the
-- gate, since a view runs as its owner.
create or replace view event_requests as
  select r.id, r.event_id, r.status, r.created_at,
         p.id as user_id, p.display_name, p.photo_url, p.region_ph
  from rsvps r
  join events e on e.id = r.event_id
  join profiles p on p.id = r.user_id
  where e.host_id = auth.uid()
    and r.status in ('pending', 'sabit')
  order by r.created_at;

revoke execute on function take_seat(uuid) from public, anon;
revoke execute on function decide_seat(uuid, boolean) from public, anon;
grant execute on function take_seat(uuid) to authenticated;
grant execute on function decide_seat(uuid, boolean) to authenticated;
grant select on my_seats, event_requests to authenticated;
