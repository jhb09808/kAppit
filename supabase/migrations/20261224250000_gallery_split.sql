-- The gallery splits two and three, and everything written stays public.
--
-- Replaces the rule the previous two migrations put in. That rule hid the
-- town from anyone who was not a kapit and hid the whole gallery with it.
-- Wrong way round: what a person writes about themselves is the
-- advertisement, and an advertisement nobody can read does not work. The
-- photos are the part worth holding back.
--
-- So: name, province, town, line and what they are here for are public, along
-- with the avatar and the first two gallery photos. The last three open on a
-- kapit, and the owner decides which two are the public ones by ordering
-- them.
--
-- Written as its own migration rather than an edit to the two above, because
-- those have already run against the database and a changed file does not
-- re-run.

-- ---------- the numbers, in one place ----------
create or replace function gallery_public_count()
  returns int language sql immutable as $$ select 2 $$;

create or replace function gallery_max()
  returns int language sql immutable as $$ select 5 $$;

grant execute on function gallery_public_count() to authenticated, anon;
grant execute on function gallery_max() to authenticated, anon;

-- ---------- the town goes back on the map ----------
--
-- Appended last, because create-or-replace cannot reorder columns.
create or replace view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat,
         city_ph
  from profiles
  where is_visible
    and suspended_at is null
    and birth_date is not null
    and birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(id);

comment on column profiles.city_ph is
  'City or town of origin, free text and public. region_ph is the province, chosen from a fixed list in the client.';

-- ---------- where a photo sits in its owner's order ----------
--
-- Counting from zero. Both read policies use it to decide whether a photo is
-- one of the public ones. Definer, because working it out means reading rows
-- the viewer may not see.
create or replace function gallery_rank(p_photo uuid)
  returns int
  language sql
  stable
  security definer
  set search_path = public
as $$
  select rank from (
    select id, (row_number() over (partition by user_id order by sort, created_at, id) - 1)::int as rank
    from profile_photos
  ) ranked
  where ranked.id = p_photo;
$$;

revoke execute on function gallery_rank(uuid) from public, anon;
grant execute on function gallery_rank(uuid) to authenticated;

-- ---------- the card ----------
--
-- Dropped rather than replaced: the column list changes shape, and
-- create-or-replace cannot do that.
drop view if exists profile_cards;

create view profile_cards as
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
         -- How many photos they have in total. The view runs as its owner, so
         -- this counts rows the viewer cannot read, which is the point: the
         -- card can then say "3 more once you kapit" and be telling the truth
         -- rather than assuming everyone filled all five. A count is not
         -- sensitive; the photos are, and those stay where they are.
         (select count(*) from profile_photos g where g.user_id = p.id)::int as photo_count
  from profiles p
  where p.is_visible
    and p.suspended_at is null
    and p.birth_date is not null
    and p.birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(p.id);

grant select on profile_cards to authenticated, anon;

-- ---------- two for anyone, the rest for kapits ----------
drop policy if exists "gallery readable by kapits" on profile_photos;
drop policy if exists "gallery read" on profile_photos;
create policy "gallery read" on profile_photos
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      not blocked_with(user_id)
      and profile_is_live(user_id)
      and (
        gallery_rank(id) < gallery_public_count()
        or are_kapits(auth.uid(), user_id)
      )
    )
  );

-- The cap now reads the same number as everything else.
create or replace function cap_gallery()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  n int;
begin
  select count(*) into n from profile_photos where user_id = new.user_id;
  if n >= gallery_max() then
    raise exception 'A profile holds at most % photos.', gallery_max()
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- ---------- reordering ----------
--
-- The person drags a photo and the whole order is rewritten in one go. Doing
-- it as one call rather than five updates matters: a half-applied reorder
-- would briefly make a photo public that the person had just dragged out of
-- the public two, and "briefly" is long enough.
create or replace function reorder_gallery(p_ids uuid[])
  returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  mine int;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  -- Every id must be the caller's own, and all of them must be here. Without
  -- the second half, a caller could send one id and leave the rest at
  -- whatever sort they had, which is not an order.
  select count(*) into mine
  from profile_photos
  where user_id = auth.uid() and id = any(p_ids);

  if mine <> array_length(p_ids, 1)
     or mine <> (select count(*) from profile_photos where user_id = auth.uid()) then
    raise exception 'That is not your gallery, or not all of it.' using errcode = '42501';
  end if;

  update profile_photos p
     set sort = v.pos
    from (select id, (ordinality - 1)::smallint as pos
            from unnest(p_ids) with ordinality as t(id, ordinality)) v
   where p.id = v.id
     and p.user_id = auth.uid();
end;
$$;

revoke execute on function reorder_gallery(uuid[]) from public, anon;
grant execute on function reorder_gallery(uuid[]) to authenticated;

-- ---------- storage reads follow the same split ----------
drop policy if exists "gallery read own or kapit" on storage.objects;
create policy "gallery read own or kapit" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'gallery'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from profile_photos g
        where g.path = storage.objects.name
          and not blocked_with(g.user_id)
          and profile_is_live(g.user_id)
          and (gallery_rank(g.id) < gallery_public_count()
               or are_kapits(auth.uid(), g.user_id))
      )
    )
  );
