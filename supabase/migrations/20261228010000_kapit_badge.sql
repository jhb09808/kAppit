-- Kapits you can see: how many, since when, and which pins on the map.
--
-- Three things the card could not say. How many people someone is kapits with
-- is the one number that tells a stranger whether this person is actually part
-- of anything here. When you became kapits is the sort of small fact a profile
-- is for. And on the map there was no way to tell a kapit from a stranger
-- without tapping every pin.
--
-- The first problem is that nothing recorded when a kapit was accepted.
-- kapits.created_at is when the request was SENT, which can be weeks earlier
-- and is not what "kapits since" means.

-- ---------- a grant that was missing before any of this ----------
--
-- profile_cards is granted to anon, and it calls are_kapits, which was granted
-- only to authenticated. A view does not launder function privileges the way
-- it launders table privileges: the table reads run as the view's owner, but
-- EXECUTE is still checked against whoever is asking. So a signed-out visitor
-- tapping a pin got "permission denied for function are_kapits" from the
-- moment the card shipped on 24 December.
--
-- It went unnoticed because the error needs the unlocked column: selecting id
-- alone never evaluates the expression, so a partial read looks fine.
--
-- The same applies to the two functions the gallery policies call. Browsing
-- signed out is a thing this app promises, so anon gets execute on all three.
grant execute on function are_kapits(uuid, uuid) to anon;
grant execute on function profile_is_live(uuid) to anon;
grant execute on function gallery_rank(uuid) to anon;

-- ---------- when ----------

alter table kapits add column if not exists accepted_at timestamptz;

-- Rows already accepted have no record of when. created_at is the closest
-- honest answer for them and it is never later than the truth.
update kapits set accepted_at = created_at
  where status = 'accepted' and accepted_at is null;

-- A trigger, not a line in each function that accepts.
--
-- There are two accept paths already (send_kapit, when they asked first, and
-- decide_kapit) and a third is one feature away. Every one of them would have
-- to remember, and the one that forgets produces a card that says "Kapits
-- since" with nothing after it. The trigger cannot be forgotten.
create or replace function stamp_kapit() returns trigger language plpgsql as $$
begin
  if new.status = 'accepted'
     and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    new.accepted_at := coalesce(new.accepted_at, now());
  elsif new.status <> 'accepted' then
    -- A kapit that stops being accepted stops having a date. Otherwise a
    -- severed and re-sent kapit would claim the old one's history.
    new.accepted_at := null;
  end if;
  return new;
end $$;

drop trigger if exists kapit_stamp on kapits;
create trigger kapit_stamp before insert or update on kapits
  for each row execute function stamp_kapit();

-- ---------- how many ----------

-- Definer, because the kapits rows themselves are not readable by a stranger
-- and should stay that way: the count is public, who they are is not.
create or replace function kapit_count(p_person uuid)
  returns int
  language sql stable security definer set search_path = public as $$
  select count(*)::int
  from kapits k
  where k.status = 'accepted'
    and (k.user_id = p_person or k.kapit_id = p_person);
$$;

grant execute on function kapit_count(uuid) to authenticated, anon;

-- When you and they became kapits, from your side. Null when you are not, which
-- is what the card keys off: a date means kapits, no date means the button.
create or replace function kapits_since(p_person uuid)
  returns timestamptz
  language sql stable security definer set search_path = public as $$
  select k.accepted_at
  from kapits k
  where k.status = 'accepted'
    and ((k.user_id = auth.uid() and k.kapit_id = p_person)
      or (k.user_id = p_person and k.kapit_id = auth.uid()))
  limit 1;
$$;

grant execute on function kapits_since(uuid) to authenticated, anon;

-- ---------- the card ----------
--
-- Appended, because create or replace view will not reorder or drop columns.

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
         case when p.note_until > now() then p.note_until end as note_until,
         kapit_count(p.id) as kapit_count,
         kapits_since(p.id) as kapits_since
  from profiles p
  where p.is_visible
    and p.suspended_at is null
    and p.birth_date is not null
    and p.birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(p.id);

grant select on profile_cards to authenticated, anon;

-- ---------- the map ----------
--
-- A pin that is already a kapit should say so without being tapped. The map
-- reads public_profiles, so the flag goes there.

create or replace view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat,
         city_ph,
         case when note_until > now() then note end as note,
         are_kapits(auth.uid(), id) as is_kapit
  from profiles
  where is_visible
    and suspended_at is null
    and birth_date is not null
    and birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(id);

grant select on public_profiles to authenticated, anon;
