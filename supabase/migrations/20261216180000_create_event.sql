-- Hosting an event, from the browser.
--
-- Same shape as set_my_location and for the same reason: events.exact_location
-- is a geography column the client has no business composing, and the address
-- of a meal is someone's home. The client sends plain fields; this builds the
-- point, and the profiles_approx trigger jitters it on the way in.
--
-- Location defaults to the host's own position. A meal is usually at the host's
-- place, so it inherits their coordinates and, through the trigger, their
-- privacy band: a host who widened their pin is not given away by the table
-- they set.

create or replace function create_event(
  p_category          event_category,
  p_title             text,
  p_starts_at         timestamptz,
  p_description       text default null,
  p_venue             text default null,
  p_seats_total       int default null,
  p_open_to_everyone  boolean default true,
  p_lng               double precision default null,
  p_lat               double precision default null
) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
  loc geography(point, 4326);
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'an event needs a title';
  end if;

  -- An hour of slack: someone writing up a meal that started at seven, at ten
  -- past seven, is not making a mistake.
  if p_starts_at < now() - interval '1 hour' then
    raise exception 'that start time has already passed';
  end if;

  if p_seats_total is not null and (p_seats_total < 1 or p_seats_total > 200) then
    raise exception 'seats must be between 1 and 200';
  end if;

  if p_lng is not null and p_lat is not null then
    if p_lng < -180 or p_lng > 180 or p_lat < -90 or p_lat > 90 then
      raise exception 'coordinates out of range';
    end if;
    loc := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  else
    select exact_location into loc from profiles where id = auth.uid();
    if loc is null then
      raise exception 'no location set yet: open the map and allow location before hosting';
    end if;
  end if;

  -- approx_location is not null, so it needs a value here; the before-insert
  -- trigger replaces it with the jittered point.
  insert into events (
    host_id, category, title, description, starts_at, venue,
    seats_total, open_to_everyone, exact_location, approx_location
  ) values (
    auth.uid(),
    p_category,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    p_starts_at,
    nullif(trim(coalesce(p_venue, '')), ''),
    p_seats_total,
    coalesce(p_open_to_everyone, true),
    loc,
    loc
  )
  returning id into new_id;

  return new_id;
end $$;

revoke execute on function create_event(event_category, text, timestamptz, text, text, int, boolean, double precision, double precision) from public, anon;
grant execute on function create_event(event_category, text, timestamptz, text, text, int, boolean, double precision, double precision) to authenticated;
