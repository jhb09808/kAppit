-- The age gate.
--
-- kAppit shows roughly where people are, lets strangers send a message, and
-- invites people into each other's homes. It also has a dating layer. Until now
-- there was no age check anywhere: birth_year was asked only of people who
-- opted into dating, and its constraint compared years, so anyone born late in
-- the year got in up to eleven months early.
--
-- The gate sits at the door, not on the dating layer. The risk is a fifteen
-- year old on a map of adult strangers, and that is the same risk whether or
-- not they ticked dating.
--
-- Four layers, because a form is not a gate:
--
--   1. handle_new_user refuses an under-18 signup. It raises, so the insert
--      into auth.users rolls back with it and no half-made account is left.
--   2. birth_date null means nobody has answered yet. That covers OAuth, which
--      never passes through our form, and every account that existed before
--      today. They answer through set_birth_date() before they reach anyone.
--   3. A before-insert trigger on the four tables where one person reaches
--      another. Triggers fire inside security definer functions, which RLS does
--      not, so there is no way around it and nothing to remember to add when
--      the next write path lands.
--   4. birth_date is locked once answered. The own-profile policy grants update
--      on the whole row, so without this a refused signup could simply write a
--      different date.

-- ---------- the column ----------

alter table profiles add column if not exists birth_date date;

comment on column profiles.birth_date is
  'The exact date never leaves the server. public_dating_profiles serves a derived age and nothing else.';

alter table profiles drop constraint if exists profiles_birth_date_sane;
alter table profiles add constraint profiles_birth_date_sane
  check (birth_date is null or birth_date between date '1900-01-01' and date '2100-01-01');

-- birth_year was a second, coarser copy of the same fact, and two copies of one
-- fact eventually disagree. It becomes derived: every client that reads it
-- keeps working, and there is one place the truth lives.
drop view if exists public_dating_profiles;

alter table profiles drop constraint if exists profiles_birth_year_check;
alter table profiles drop column if exists birth_year;
alter table profiles add column birth_year int
  generated always as (extract(year from birth_date)::int) stored;

-- ---------- asking ----------

create or replace function is_adult(p_user uuid default null) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
     where id = coalesce(p_user, auth.uid())
       and birth_date is not null
       and birth_date <= (current_date - interval '18 years')::date)
$$;

-- For OAuth signups and every account that predates this migration. The form
-- cannot be trusted, so the same arithmetic runs here.
create or replace function set_birth_date(p_birth date) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if p_birth is null then
    raise exception 'we need your date of birth';
  end if;
  if p_birth > current_date then
    raise exception 'that date has not happened yet';
  end if;
  if p_birth > (current_date - interval '18 years')::date then
    raise exception 'kAppit is for adults';
  end if;

  -- Tells the lock below that this write is the sanctioned one. Transaction
  -- local, so it cannot leak into the next statement on this connection.
  perform set_config('kappit.gate', 'open', true);

  -- Only from null. A date that can be rewritten is not a gate: get refused,
  -- change the answer, come back.
  update profiles set birth_date = p_birth
   where id = auth.uid() and birth_date is null;

  if not found then
    raise exception 'that is already answered';
  end if;
end $$;

revoke execute on function set_birth_date(date) from public, anon;
grant execute on function set_birth_date(date) to authenticated;
grant execute on function is_adult(uuid) to authenticated;

-- ---------- the lock ----------

create or replace function lock_birth_date() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.birth_date is distinct from old.birth_date
     and auth.uid() is not null
     and coalesce(current_setting('kappit.gate', true), '') <> 'open' then
    raise exception 'your date of birth is not editable here';
  end if;
  return new;
end $$;

drop trigger if exists profiles_birth_date_locked on profiles;
create trigger profiles_birth_date_locked before update on profiles
  for each row execute function lock_birth_date();

-- ---------- signup ----------

create or replace function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  v_birth date;
begin
  begin
    v_birth := nullif(trim(new.raw_user_meta_data ->> 'birth_date'), '')::date;
  exception when others then
    raise exception 'that date did not make sense';
  end;

  if v_birth is not null and v_birth > (current_date - interval '18 years')::date then
    raise exception 'kAppit is for adults';
  end if;

  -- A display name from the email local part is a starting point, not a
  -- decision: the person edits it on their profile, so this must never
  -- overwrite a row that already exists.
  insert into profiles (id, display_name, photo_url, birth_date)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Kababayan'
    ),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')), ''),
    v_birth
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------- reaching another person ----------

create or replace function require_adult() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  -- No auth.uid() is the service role: migrations, seeding, the dashboard.
  -- That is not one person reaching another.
  if auth.uid() is null then
    return new;
  end if;
  if not is_adult() then
    raise exception 'tell us your date of birth first';
  end if;
  return new;
end $$;

drop trigger if exists kapits_adult on kapits;
create trigger kapits_adult before insert on kapits
  for each row execute function require_adult();

drop trigger if exists rsvps_adult on rsvps;
create trigger rsvps_adult before insert on rsvps
  for each row execute function require_adult();

drop trigger if exists events_adult on events;
create trigger events_adult before insert on events
  for each row execute function require_adult();

drop trigger if exists messages_adult on messages;
create trigger messages_adult before insert on messages
  for each row execute function require_adult();

-- Blocks and reports are deliberately not gated. Someone who has not answered
-- yet can still protect themselves, and a safety action should never wait on
-- paperwork.

-- ---------- being found ----------

-- Nobody who has not passed the gate appears on the map, so an ungated account
-- cannot be discovered while it waits.
create or replace view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat
  from profiles
  where is_visible
    and birth_date is not null
    and birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(id);

-- Gender and age are deliberately absent from public_profiles above. They are
-- served only here, and only to a viewer who has opted into dating themselves,
-- which is the same rule the dating badge follows. Age is now counted from the
-- full date rather than by subtracting years, so it no longer reads a year high
-- for most of the year.
create view public_dating_profiles as
  select p.id, p.gender, p.birth_year,
         extract(year from age(p.birth_date))::int as age
  from profiles p
  where p.is_visible
    and p.open_to_dating
    and p.birth_date is not null
    and p.birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(p.id)
    and exists (select 1 from profiles me where me.id = auth.uid() and me.open_to_dating);

grant select on public_dating_profiles to authenticated;
