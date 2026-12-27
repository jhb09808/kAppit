-- The note: one line about right now, over your avatar, gone in twelve hours.
--
-- A profile says who someone is. A note says what they are doing today, which
-- is the thing that actually gets two people to a table. Those decay at very
-- different rates, so the note carries an expiry and the bio does not.
--
-- Stored as a deadline rather than a countdown. "Expires at 07:21" survives a
-- restart and cannot drift; "twelve hours left" has to be recomputed by
-- something, and whatever that something is will eventually not run. Every
-- read asks one question: is note_until still in the future.
--
-- Nothing deletes expired notes. They simply stop being returned, which means
-- a late sweep is a tidy-up rather than a correctness fix, and a clock skew
-- cannot resurrect one.

alter table profiles add column if not exists note text;
alter table profiles add column if not exists note_until timestamptz;

alter table profiles drop constraint if exists profiles_note_len;
alter table profiles add constraint profiles_note_len
  check (note is null or char_length(note) <= 80);

comment on column profiles.note is
  'One line about right now, at most 80 characters. Live only while note_until is in the future. Set through set_note(), never written directly.';

-- The bio grows to 300. One line was enough when the card was a list row; the
-- profile has room for someone to actually introduce themselves.
alter table profiles drop constraint if exists profiles_bio_len;
alter table profiles add constraint profiles_bio_len
  check (bio is null or char_length(bio) <= 300);

create or replace function note_hours()
  returns int language sql immutable as $$ select 12 $$;
grant execute on function note_hours() to authenticated, anon;

-- ---------- the column is not writable by hand ----------
--
-- The own-profile policy grants update on the whole row, so without this a
-- person could set note_until to any date they liked and the twelve hours
-- would be decoration. Same shape as the birth_date and moderation locks: a
-- trigger, because a trigger fires inside a security definer function and a
-- policy does not, and a transaction-local flag that only set_note sets.
create or replace function lock_note()
  returns trigger
  language plpgsql
  as $$
begin
  if (new.note is distinct from old.note or new.note_until is distinct from old.note_until)
     and coalesce(current_setting('kappit.note', true), '') <> 'open'
     and auth.uid() is not null then
    raise exception 'A note is set through set_note().' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists lock_note_t on profiles;
create trigger lock_note_t before update on profiles
  for each row execute function lock_note();

-- ---------- writing one ----------
--
-- One entry point, so the expiry can never be set by hand and an edit always
-- restarts the clock: an edit is a new note, not an extension of a stale one.
create or replace function set_note(p_text text)
  returns timestamptz
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  t text := nullif(btrim(coalesce(p_text, '')), '');
  ends timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  -- The same bar as every other write path: adult, not suspended. A note is
  -- public text next to your face, so it is not a lesser kind of posting.
  if not is_adult() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if exists (select 1 from profiles where id = auth.uid() and suspended_at is not null) then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;

  if t is not null and char_length(t) > 80 then
    raise exception 'A note is at most 80 characters.' using errcode = 'check_violation';
  end if;

  ends := case when t is null then null
               else now() + (note_hours() || ' hours')::interval end;

  perform set_config('kappit.note', 'open', true);   -- transaction-local
  update profiles
     set note = t,
         note_until = ends
   where id = auth.uid();
  perform set_config('kappit.note', '', true);

  return ends;
end;
$$;

revoke execute on function set_note(text) from public, anon;
grant execute on function set_note(text) to authenticated;

-- ---------- a moderator clearing one ----------
create or replace function clear_note(p_user uuid, p_note text)
  returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if not is_moderator() then
    raise exception 'Not a moderator.' using errcode = '42501';
  end if;

  perform set_config('kappit.note', 'open', true);
  update profiles set note = null, note_until = null where id = p_user;
  perform set_config('kappit.note', '', true);

  insert into moderation_actions (actor_id, subject_id, action, note)
  values (auth.uid(), p_user, 'clear_note', p_note);
end;
$$;

revoke execute on function clear_note(uuid, text) from public, anon;
grant execute on function clear_note(uuid, text) to authenticated;

-- The log constrains which actions it accepts. This is the existing list with
-- clear_note added, not a new list: rewriting it from memory last time
-- silently dropped dismiss and warn, which the moderation queue uses.
alter table moderation_actions drop constraint if exists moderation_actions_action_check;
alter table moderation_actions add constraint moderation_actions_action_check
  check (action in ('suspend', 'unsuspend', 'hide_event', 'dismiss', 'warn',
                    'remove_photo', 'clear_note'));

-- ---------- reading one ----------
--
-- Expired notes are filtered here rather than deleted, so every reader gets
-- the same answer without anything having to run on a schedule.
create or replace view profile_cards as
  select p.id,
         p.display_name,
         p.photo_url,
         p.region_ph,
         p.city_ph,
         p.bio,
         p.primary_type,
         p.open_to_friends,
         p.open_to_dating,
         p.is_new_arrival,
         p.is_verified,
         st_x(p.approx_location::geometry) as approx_lng,
         st_y(p.approx_location::geometry) as approx_lat,
         (p.id = auth.uid() or are_kapits(auth.uid(), p.id)) as unlocked,
         (select count(*) from profile_photos g where g.user_id = p.id)::int as photo_count,
         case when p.note_until > now() then p.note end as note,
         case when p.note_until > now() then p.note_until end as note_until
  from profiles p
  where p.is_visible
    and p.suspended_at is null
    and p.birth_date is not null
    and p.birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(p.id);

grant select on profile_cards to authenticated, anon;

-- The map carries the note too: a pin whose person is free right now is the
-- one worth tapping, and that is the whole point of a note.
create or replace view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat,
         city_ph,
         case when note_until > now() then note end as note
  from profiles
  where is_visible
    and suspended_at is null
    and birth_date is not null
    and birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(id);
