-- Moderation.
--
-- Reports have been landing in a table with an insert policy and no select
-- policy, which means the table was write-only: nobody could read a report,
-- including the person who has to act on one. The terms of service now promise
-- that reports are read and acted on, so this is the half that makes that true.
--
-- The shape:
--
--   A moderator is a flag on a profile, set by hand. One person runs kAppit;
--   a roles table would be ceremony around a boolean.
--
--   Suspension is a timestamp on the profile, enforced by the same before-insert
--   trigger that enforces the age gate, so there is one place where "may this
--   person reach another person" is decided and it cannot be forgotten when the
--   next write path lands.
--
--   Every moderation action is written to moderation_actions. A safety system
--   that cannot say who did what to whom is not one, and the terms promise an
--   appeal, which needs a record to appeal against.
--
--   A moderator can read the messages of a reported conversation and no others.
--   The privacy policy says we read specific messages when a report makes it
--   necessary, so the database says the same thing rather than trusting the
--   screen to be careful.

-- ---------- who moderates ----------

alter table profiles add column if not exists is_moderator boolean not null default false;

comment on column profiles.is_moderator is
  'Set by hand in the SQL editor. There is no UI to grant it, on purpose.';

create or replace function is_moderator(p_user uuid default null) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
     where id = coalesce(p_user, auth.uid()) and is_moderator)
$$;

grant execute on function is_moderator(uuid) to authenticated;

-- ---------- suspension ----------

alter table profiles add column if not exists suspended_at timestamptz;
alter table profiles add column if not exists suspended_reason text;

create index if not exists profiles_suspended_idx on profiles (suspended_at)
  where suspended_at is not null;

-- Same lock as birth_date: the own-profile policy grants update on the whole
-- row, so without this a suspended person could lift their own suspension.
create or replace function lock_moderation_fields() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if (new.suspended_at is distinct from old.suspended_at
      or new.suspended_reason is distinct from old.suspended_reason
      or new.is_moderator is distinct from old.is_moderator)
     and auth.uid() is not null
     and coalesce(current_setting('kappit.moderating', true), '') <> 'on' then
    raise exception 'that is not yours to change';
  end if;
  return new;
end $$;

drop trigger if exists profiles_moderation_locked on profiles;
create trigger profiles_moderation_locked before update on profiles
  for each row execute function lock_moderation_fields();

-- ---------- one gate for reaching another person ----------

-- Replaces require_adult(). Same four tables, same before-insert position, now
-- answering the whole question rather than half of it.
create or replace function require_standing() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  p profiles%rowtype;
begin
  -- No auth.uid() is the service role: migrations, seeding, the dashboard.
  if auth.uid() is null then
    return new;
  end if;

  select * into p from profiles where id = auth.uid();

  if p.birth_date is null
     or p.birth_date > (current_date - interval '18 years')::date then
    raise exception 'tell us your date of birth first';
  end if;

  if p.suspended_at is not null then
    raise exception 'your account is suspended';
  end if;

  return new;
end $$;

drop trigger if exists kapits_adult on kapits;
drop trigger if exists rsvps_adult on rsvps;
drop trigger if exists events_adult on events;
drop trigger if exists messages_adult on messages;

drop trigger if exists kapits_standing on kapits;
create trigger kapits_standing before insert on kapits
  for each row execute function require_standing();

drop trigger if exists rsvps_standing on rsvps;
create trigger rsvps_standing before insert on rsvps
  for each row execute function require_standing();

drop trigger if exists events_standing on events;
create trigger events_standing before insert on events
  for each row execute function require_standing();

drop trigger if exists messages_standing on messages;
create trigger messages_standing before insert on messages
  for each row execute function require_standing();

-- Blocks and reports stay ungated, as before. A suspended person can still
-- protect themselves, and a person being harassed by someone who was suspended
-- after the fact can still file.

-- ---------- the report queue ----------

alter table reports add column if not exists handled_at timestamptz;
alter table reports add column if not exists handled_by uuid references profiles(id) on delete set null;
alter table reports add column if not exists resolution text;

create index if not exists reports_open_idx on reports (created_at desc)
  where handled_at is null;

create table if not exists moderation_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id) on delete set null,
  action text not null check (action in ('suspend','unsuspend','hide_event','dismiss','warn')),
  subject_user uuid references profiles(id) on delete set null,
  subject_kind report_kind,
  subject_id uuid,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists moderation_actions_subject_idx
  on moderation_actions (subject_user, created_at desc);

alter table moderation_actions enable row level security;

-- ---------- who may read what ----------

-- reports had an insert policy and nothing else, so no row was readable by
-- anyone. These two are the first way anything gets read.
drop policy if exists "reports: moderators read" on reports;
create policy "reports: moderators read" on reports
  for select using (is_moderator());

drop policy if exists "reports: moderators handle" on reports;
create policy "reports: moderators handle" on reports
  for update using (is_moderator()) with check (is_moderator());

drop policy if exists "actions: moderators read" on moderation_actions;
create policy "actions: moderators read" on moderation_actions
  for select using (is_moderator());

-- No insert policy on moderation_actions: rows are written by the functions
-- below, which are security definer. A moderator cannot hand-write history.

-- ---------- what a moderator sees ----------

create or replace view moderation_queue as
  select r.id, r.created_at, r.kind, r.reason, r.note,
         r.subject_id, r.handled_at, r.resolution,
         r.reporter_id, rep.display_name as reporter_name,
         r.reported_user_id, sub.display_name as reported_name,
         sub.suspended_at as reported_suspended_at,
         ev.title as event_title
  from reports r
  left join profiles rep on rep.id = r.reporter_id
  left join profiles sub on sub.id = r.reported_user_id
  left join events ev on r.kind = 'event' and ev.id = r.subject_id
  where is_moderator()
  order by r.handled_at nulls first, r.created_at desc;

-- Grouped by person, because three reports about one person is a different
-- thing from three reports about three people, and a queue of rows hides that.
create or replace view moderation_people as
  select p.id,
         p.display_name,
         p.suspended_at,
         p.suspended_reason,
         count(*) filter (where r.handled_at is null)::int as open_reports,
         count(*)::int as total_reports,
         max(r.created_at) as last_report_at,
         array_agg(distinct r.reason::text) as reasons
  from reports r
  join profiles p on p.id = r.reported_user_id
  where is_moderator()
  group by p.id, p.display_name, p.suspended_at, p.suspended_reason
  order by count(*) filter (where r.handled_at is null) desc, max(r.created_at) desc;

grant select on moderation_queue, moderation_people to authenticated;

-- The privacy policy says we read specific messages when a report is filed
-- about a conversation and reading them is necessary. So a moderator can read
-- the messages of a reported thread and of no other thread, and the database
-- is what enforces that rather than the screen being careful.
create or replace function reported_thread(p_report uuid)
  returns table (id uuid, sender_id uuid, sender_name text, body text, sent_at timestamptz)
  language sql stable security definer set search_path = public as $$
  select m.id, m.sender_id, p.display_name, m.body, m.sent_at
  from reports r
  join messages m on m.conversation_id = r.subject_id
  join profiles p on p.id = m.sender_id
  where r.id = p_report
    and r.kind = 'thread'
    and is_moderator()
  order by m.sent_at
$$;

revoke execute on function reported_thread(uuid) from public, anon;
grant execute on function reported_thread(uuid) to authenticated;

-- ---------- acting ----------

create or replace function resolve_report(p_report uuid, p_resolution text)
  returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_moderator() then raise exception 'not a moderator'; end if;

  update reports
     set handled_at = now(), handled_by = auth.uid(), resolution = coalesce(p_resolution, '')
   where id = p_report and handled_at is null;

  if not found then raise exception 'already handled, or no such report'; end if;

  insert into moderation_actions (actor_id, action, subject_user, subject_kind, subject_id, note)
  select auth.uid(), 'dismiss', r.reported_user_id, r.kind, r.subject_id, coalesce(p_resolution, '')
  from reports r where r.id = p_report;
end $$;

create or replace function suspend_person(p_user uuid, p_reason text)
  returns void language plpgsql security definer set search_path = public as $$
declare
  target profiles%rowtype;
begin
  if not is_moderator() then raise exception 'not a moderator'; end if;
  if p_user = auth.uid() then raise exception 'you cannot suspend yourself'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'a suspension needs a reason'; end if;

  select * into target from profiles where id = p_user;
  if not found then raise exception 'no such person'; end if;

  -- A moderator suspending another moderator is either a mistake or a fight.
  -- Take the flag off first, deliberately, in the SQL editor.
  if target.is_moderator then raise exception 'that person is a moderator'; end if;
  if target.suspended_at is not null then raise exception 'already suspended'; end if;

  perform set_config('kappit.moderating', 'on', true);
  update profiles
     set suspended_at = now(), suspended_reason = trim(p_reason), is_visible = false
   where id = p_user;

  insert into moderation_actions (actor_id, action, subject_user, note)
  values (auth.uid(), 'suspend', p_user, trim(p_reason));

  -- Everything they were about to do with other people stops now. Their events
  -- go, which releases the seats; their kapits and seats go. Messages already
  -- sent stay, because the person who received them may need them for a report.
  delete from events where host_id = p_user and starts_at > now();
  delete from rsvps where user_id = p_user;
  delete from kapits where user_id = p_user or kapit_id = p_user;
end $$;

create or replace function unsuspend_person(p_user uuid, p_note text default '')
  returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_moderator() then raise exception 'not a moderator'; end if;

  perform set_config('kappit.moderating', 'on', true);
  update profiles set suspended_at = null, suspended_reason = null
   where id = p_user and suspended_at is not null;

  if not found then raise exception 'that person is not suspended'; end if;

  insert into moderation_actions (actor_id, action, subject_user, note)
  values (auth.uid(), 'unsuspend', p_user, coalesce(p_note, ''));
end $$;

create or replace function hide_event(p_event uuid, p_note text)
  returns void language plpgsql security definer set search_path = public as $$
declare
  host uuid;
begin
  if not is_moderator() then raise exception 'not a moderator'; end if;

  select host_id into host from events where id = p_event;
  if not found then raise exception 'no such table'; end if;

  delete from events where id = p_event;

  insert into moderation_actions (actor_id, action, subject_user, subject_kind, subject_id, note)
  values (auth.uid(), 'hide_event', host, 'event', p_event, coalesce(p_note, ''));
end $$;

revoke execute on function resolve_report(uuid, text) from public, anon;
revoke execute on function suspend_person(uuid, text) from public, anon;
revoke execute on function unsuspend_person(uuid, text) from public, anon;
revoke execute on function hide_event(uuid, text) from public, anon;
grant execute on function resolve_report(uuid, text) to authenticated;
grant execute on function suspend_person(uuid, text) to authenticated;
grant execute on function unsuspend_person(uuid, text) to authenticated;
grant execute on function hide_event(uuid, text) to authenticated;

-- ---------- a suspended person is not on the map ----------

create or replace view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat
  from profiles
  where is_visible
    and suspended_at is null
    and birth_date is not null
    and birth_date <= (current_date - interval '18 years')::date
    and not blocked_with(id);

create or replace view public_events as
  select e.id, e.host_id, e.category, e.title, e.description, e.starts_at, e.venue, e.open_to_everyone, e.seats_total,
         (select count(*) from rsvps r where r.event_id = e.id and r.status = 'confirmed')::int as seats_taken,
         e.sabit_open,
         (e.starts_at::date = (now() at time zone 'utc')::date) as is_live,
         st_x(e.approx_location::geometry) as approx_lng, st_y(e.approx_location::geometry) as approx_lat
  from events e
  join profiles h on h.id = e.host_id
  where e.starts_at > now() - interval '3 hours'
    and h.suspended_at is null
    and not blocked_with(e.host_id);

-- ---------- telling the person ----------

-- Their own row is readable through the own-profile policy, but a suspended
-- person needs the reason without the client having to know which columns to
-- ask for.
create or replace function my_standing()
  returns table (suspended boolean, reason text, since timestamptz)
  language sql stable security definer set search_path = public as $$
  select p.suspended_at is not null, p.suspended_reason, p.suspended_at
  from profiles p where p.id = auth.uid()
$$;

grant execute on function my_standing() to authenticated;
