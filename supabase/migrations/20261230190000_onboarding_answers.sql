-- Onboarding writes a whole profile in one go, and three things it collects
-- have nowhere to land.
--
-- 1. "Were you born in the Philippines" is a new fact about a person.
-- 2. Someone who answers no gives one free line for anywhere on earth, which
--    is not a province and not a Philippine town, so it cannot be squeezed
--    into region_ph or city_ph without those column names becoming lies.
-- 3. "What are you here for" takes several answers now. The table holds one
--    primary_type plus two booleans, which can represent at most friends,
--    dating, and one other thing.
--
-- Everything here is additive. primary_type, open_to_friends and open_to_dating
-- stay, stay correct, and stay readable by every query that already reads them,
-- because the client in the field is still reading them and a migration that
-- breaks the running app to tidy a schema is not worth it. A later migration
-- can drop them once nothing reads them.

-- ---------- where you are from ----------

alter table profiles add column if not exists born_ph boolean;
alter table profiles add column if not exists home_place text;

comment on column profiles.born_ph is
  'Were you born in the Philippines. Null means never asked, which is every row that predates onboarding. Decides which of the two origin shapes below is filled in.';
comment on column profiles.home_place is
  'Where someone not born in the Philippines is from, free text, anywhere in the world, public. region_ph and city_ph stay for people who were.';

-- Rows that predate this knew a province, and a province is a Philippine
-- province, so born_ph is true for them. Rows with neither stay null: not
-- asked is not the same as answered no, and guessing no would quietly tell
-- the profile card to render an origin the person never gave.
update profiles
   set born_ph = true
 where born_ph is null
   and region_ph is not null
   and region_ph <> '';

-- ---------- what you are here for ----------

alter table profiles add column if not exists types person_type[] not null default '{}';

comment on column profiles.types is
  'Every reason this person is on kAppit, not just the main one. primary_type is kept in step as types[1] by the trigger below, for readers that still expect a single value.';

-- Backfill from the three columns that carried this before.
--
-- Order matters and is not alphabetical. The first element is the one the
-- person leads with, which is what the profile card shows biggest, so
-- primary_type goes first and the two booleans follow. Sorting instead would
-- use the enum's declaration order, under which 'friends' precedes 'dating',
-- and everyone who chose dating as their main reason and was also open to
-- friends would quietly be relabelled. The explicit ordinal also removes the
-- duplicate that 'friends' with open_to_friends would otherwise produce,
-- without a distinct that would destroy the ordering.
update profiles
   set types = (
         select array_agg(t order by ord)
           from (
                      select primary_type as t, 0 as ord
            union all select 'friends'::person_type, 1 where open_to_friends and primary_type <> 'friends'
            union all select 'dating'::person_type,  2 where open_to_dating  and primary_type <> 'dating'
           ) s
       )
 where types = '{}';

-- Keep the old three correct from the new one, in the database rather than in
-- the client, so a row written by anything at all stays consistent: the app,
-- a later migration, a hand-edit in the Supabase dashboard.
create or replace function sync_primary_type() returns trigger
language plpgsql as $$
begin
  if new.types is null or array_length(new.types, 1) is null then
    -- Nothing selected. Leave the old columns as they are rather than
    -- inventing a default that would put this person in a category.
    return new;
  end if;

  new.primary_type    := new.types[1];
  new.open_to_friends := 'friends' = any(new.types);
  new.open_to_dating  := 'dating'  = any(new.types);
  return new;
end;
$$;

drop trigger if exists sync_primary_type on profiles;
create trigger sync_primary_type
  before insert or update of types on profiles
  for each row execute function sync_primary_type();

-- ---------- the views ----------
--
-- Appended, not edited in place: create or replace view cannot reorder or drop
-- columns, so new ones go on the end.

create or replace view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat,
         city_ph,
         case when note_until > now() then note end as note,
         are_kapits(auth.uid(), id) as is_kapit,
         born_ph,
         home_place,
         types
  from profiles
  where is_visible
    and suspended_at is null
    and birth_date is not null
    and birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(id);

grant select on public_profiles to authenticated, anon;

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
         kapits_since(p.id) as kapits_since,
         p.born_ph,
         p.home_place,
         p.types
  from profiles p
  where p.is_visible
    and p.suspended_at is null
    and p.birth_date is not null
    and p.birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(p.id);

grant select on profile_cards to authenticated, anon;
