-- Profile photos.
--
-- photo_url has been read in six places and written in none. There is no file
-- input anywhere in the app, so every pin on the map is a pair of initials and
-- the original idea, person pins as faces, has never actually existed.
--
-- Two things worth deciding before any of it:
--
-- A profile photo is public. public_profiles already decides who is on the
-- map, and the photo rides along with the name and bio. So the bucket is
-- public-read: a URL only reaches someone through that view, and the view
-- already excludes the hidden, the suspended, the ungated and the blocked.
-- Signed URLs would add a round trip per pin for a photo the viewer is
-- entitled to see anyway.
--
-- photo_url must point at our own storage, in the person's own folder. The
-- own-profile policy grants update on the whole row, so without a constraint
-- anyone could point their photo at any address on the internet: a tracking
-- pixel that collects the IP of everyone who opens the map, or an image that
-- is not theirs and cannot be moderated because it is not ours to remove.

-- ---------- the bucket ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Two megabytes is after the client has resized. An original off a phone is
-- four or five, so anything arriving at the cap did not go through our code.

-- Path is <user id>/<random>.jpg, so the first folder is the owner and the
-- policies below are one comparison.
drop policy if exists "avatars: anyone reads" on storage.objects;
create policy "avatars: anyone reads" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars: own folder write" on storage.objects;
create policy "avatars: own folder write" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "avatars: own folder replace" on storage.objects;
create policy "avatars: own folder replace" on storage.objects
  for update to authenticated using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "avatars: own folder delete" on storage.objects;
create policy "avatars: own folder delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]);

-- ---------- the column has to point at us ----------

-- handle_new_user used to copy whatever avatar the OAuth provider handed over.
-- That is a third-party URL: it tells Google or Facebook the IP of everyone
-- who opens the map, it breaks when they rotate it, and it is not ours to take
-- down when someone reports it. Anyone signing in with a provider now starts
-- with initials and uploads a photo like everybody else.
update profiles set photo_url = null
 where photo_url is not null
   and photo_url not like '%/storage/v1/object/public/avatars/%';

alter table profiles drop constraint if exists profiles_photo_is_ours;
alter table profiles add constraint profiles_photo_is_ours
  check (
    photo_url is null
    or photo_url like '%/storage/v1/object/public/avatars/' || id::text || '/%');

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
  -- overwrite a row that already exists. No photo is taken from the provider;
  -- see the note above.
  insert into profiles (id, display_name, birth_date)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Kababayan'
    ),
    v_birth
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------- a moderator can take a photo down ----------

-- An inappropriate profile photo is one of the most ordinary moderation cases
-- there is, and suspending the whole account for it is the only tool that
-- existed. This removes the photo and leaves the person alone.
create or replace function remove_photo(p_user uuid, p_note text)
  returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_moderator() then raise exception 'not a moderator'; end if;

  update profiles set photo_url = null where id = p_user and photo_url is not null;
  if not found then raise exception 'they have no photo'; end if;

  insert into moderation_actions (actor_id, action, subject_user, note)
  values (auth.uid(), 'remove_photo', p_user, coalesce(p_note, ''));
end $$;

alter table moderation_actions drop constraint if exists moderation_actions_action_check;
alter table moderation_actions add constraint moderation_actions_action_check
  check (action in ('suspend','unsuspend','hide_event','dismiss','warn','remove_photo'));

revoke execute on function remove_photo(uuid, text) from public, anon;
grant execute on function remove_photo(uuid, text) to authenticated;

-- The file itself stays in the bucket: the policies only let its owner delete
-- it, and widening that so moderators can reach into anyone's folder is a
-- bigger key than this needs. Nulling the column takes it off every surface
-- that shows it, which is what a report is asking for. The orphan is rubbish,
-- not exposure, and account deletion clears the folder.

-- ---------- the moderator needs to see it ----------

create or replace view moderation_people as
  select p.id,
         p.display_name,
         p.suspended_at,
         p.suspended_reason,
         count(*) filter (where r.handled_at is null)::int as open_reports,
         count(*)::int as total_reports,
         max(r.created_at) as last_report_at,
         array_agg(distinct r.reason::text) as reasons,
         -- Appended rather than slotted in beside the name: create or replace
         -- can add a column at the end and cannot reorder one.
         p.photo_url
  from reports r
  join profiles p on p.id = r.reported_user_id
  where is_moderator()
  group by p.id, p.display_name, p.photo_url, p.suspended_at, p.suspended_reason
  order by count(*) filter (where r.handled_at is null) desc, max(r.created_at) desc;

grant select on moderation_people to authenticated;
