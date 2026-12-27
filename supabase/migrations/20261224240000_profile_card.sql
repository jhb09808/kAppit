-- The profile card, and what a stranger is not shown.
--
-- Tapping a pin used to open a stub: a name, a bio and a type. This makes it
-- a real profile, and draws a line through it.
--
-- Public, to anyone who can see the person on the map at all: photo, name,
-- province, bio, and what they are on kAppit for. That is the set you need in
-- order to decide whether to kapit someone. Hide any of it and nobody ever
-- connects, because nobody reaches out to a blank pin.
--
-- Kapits only: the city or town, and the photo gallery. Both of those are
-- about a person's actual life rather than their advertisement, and both are
-- the kind of thing that is fine to show someone who asked and was accepted,
-- and not fine to hand to everyone who pans the map past them. It also gives
-- the kapit itself a point: there is something on the other side of it.
--
-- The gate is in the database, not the interface. A client that forgets to
-- hide the city gets null instead, and a gallery photo has no readable URL
-- without a row the viewer is allowed to read.

-- ---------- are we kapits ----------
--
-- One row holds the tie, whichever way round it was asked, so this looks both
-- ways. Security definer because the asker is allowed to know this about a
-- row where neither party is them in the position RLS expects.
create or replace function are_kapits(p_a uuid, p_b uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select p_a is not null and p_b is not null and exists (
    select 1 from kapits
    where status = 'accepted'
      and ((user_id = p_a and kapit_id = p_b) or (user_id = p_b and kapit_id = p_a))
  );
$$;

revoke execute on function are_kapits(uuid, uuid) from public, anon;
grant execute on function are_kapits(uuid, uuid) to authenticated;

-- Whether a person is on the map at all. A plain "exists (select 1 from
-- profiles ...)" inside a policy runs as the viewer, and the viewer cannot
-- read another person's profiles row, so it is always false and the gate
-- closes on everyone. Definer, like the rest of these helpers.
create or replace function profile_is_live(p_user uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = p_user and is_visible and suspended_at is null
  );
$$;

revoke execute on function profile_is_live(uuid) from public, anon;
grant execute on function profile_is_live(uuid) to authenticated;

-- ---------- the card ----------
--
-- Same visibility rules as public_profiles, because a card nobody may see is
-- not a card. The only difference is the reveal.
create or replace view profile_cards as
  select p.id,
         p.display_name,
         p.photo_url,
         p.region_ph,
         p.bio,
         p.primary_type,
         p.open_to_friends,
         p.open_to_dating,
         p.is_new_arrival,
         p.is_verified,
         st_x(p.approx_location::geometry) as approx_lng,
         st_y(p.approx_location::geometry) as approx_lat,
         -- Yours always; a kapit's once they accepted; otherwise nothing.
         case when p.id = auth.uid() or are_kapits(auth.uid(), p.id)
              then p.city_ph end as city_ph,
         (p.id = auth.uid() or are_kapits(auth.uid(), p.id)) as unlocked
  from profiles p
  where p.is_visible
    and p.suspended_at is null
    and p.birth_date is not null
    and p.birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(p.id);

grant select on profile_cards to authenticated, anon;

-- ---------- the gallery ----------
--
-- Five, because the cap has to be somewhere and every photo is something a
-- moderator may one day have to look at. The avatar is not one of these: it
-- stays in profiles.photo_url and stays public.
create table if not exists profile_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  path text not null unique,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists profile_photos_user on profile_photos (user_id, sort, created_at);

-- The path is where the file sits in the bucket, and the first segment is
-- whose it is. Without this, a row could point at someone else's file and the
-- storage policy would happily serve it, because storage checks the folder
-- and this table checks nothing.
alter table profile_photos drop constraint if exists profile_photos_is_ours;
alter table profile_photos add constraint profile_photos_is_ours
  check (split_part(path, '/', 1) = user_id::text);

alter table profile_photos enable row level security;

drop policy if exists "gallery readable by kapits" on profile_photos;
create policy "gallery readable by kapits" on profile_photos
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      are_kapits(auth.uid(), user_id)
      and not blocked_with(user_id)
      and profile_is_live(user_id)
    )
  );

drop policy if exists "own gallery" on profile_photos;
create policy "own gallery" on profile_photos
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Five is enforced here rather than in a policy, because a policy does not
-- fire inside a security definer function and a trigger does. Counted at
-- insert, so the sixth is refused and the first five are untouched.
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
  if n >= 5 then
    raise exception 'A profile holds at most five photos.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists cap_gallery_t on profile_photos;
create trigger cap_gallery_t before insert on profile_photos
  for each row execute function cap_gallery();

-- Suspended and under-18 accounts cannot add to a gallery, same as every
-- other write path.
drop trigger if exists require_standing_gallery on profile_photos;
create trigger require_standing_gallery before insert on profile_photos
  for each row execute function require_standing();

grant select, insert, update, delete on profile_photos to authenticated;

-- ---------- removing one, as a moderator ----------
create or replace function remove_gallery_photo(p_photo uuid, p_note text)
  returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  owner uuid;
begin
  if not is_moderator() then
    raise exception 'Not a moderator.' using errcode = '42501';
  end if;

  select user_id into owner from profile_photos where id = p_photo;
  if owner is null then
    raise exception 'No such photo.' using errcode = 'no_data_found';
  end if;

  delete from profile_photos where id = p_photo;

  insert into moderation_actions (actor_id, subject_id, action, note)
  values (auth.uid(), owner, 'remove_photo', p_note);
end;
$$;

revoke execute on function remove_gallery_photo(uuid, text) from public, anon;
grant execute on function remove_gallery_photo(uuid, text) to authenticated;

-- ---------- storage ----------
--
-- The avatars bucket is public, because an avatar is. This one is NOT, and
-- that is the whole point: a public bucket serves anyone who has the URL, so
-- the moment a gallery path leaked the kapit gate would be decoration. Private
-- means the client has to ask for a signed URL, and it can only ask for paths
-- it got from profile_photos, which the policy above already filtered.
--
-- SVG is absent on purpose, as in avatars: it is a document that can carry
-- script, not a picture.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Writes: your own folder only.
drop policy if exists "gallery insert own" on storage.objects;
create policy "gallery insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gallery'
              and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "gallery update own" on storage.objects;
create policy "gallery update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'gallery'
         and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "gallery delete own" on storage.objects;
create policy "gallery delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gallery'
         and (storage.foldername(name))[1] = auth.uid()::text);

-- Reads: your own, or a kapit's, and only while a row for it still exists.
-- Deleting the row is therefore enough to revoke access even if the file
-- outlives it, which matters when a moderator removes a photo.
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
          and are_kapits(auth.uid(), g.user_id)
          and not blocked_with(g.user_id)
      )
    )
  );
