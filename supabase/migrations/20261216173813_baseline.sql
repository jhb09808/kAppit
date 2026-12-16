-- kAppit · Supabase schema
-- Run in the SQL editor of a fresh Supabase project. PostGIS is on by default in Supabase.
--
-- Privacy is enforced HERE, not in the client:
--   * exact locations live in columns the client can never read (RLS + a view)
--   * the client only ever sees approx_* columns, jittered once at write time
--   * meal/event addresses are released only to confirmed guests via a function

create extension if not exists postgis;

-- ---------- profiles ----------
create type person_type as enum ('new_arrival','friends','dating','cook','student','ate_kuya','free_now','konduktor');

-- Dating layer only. Never returned by public_profiles; see public_dating_profiles.
create type gender_t as enum ('woman','man','nonbinary');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  photo_url text,
  region_ph text,                       -- "Iloilo", "Cebu" — where in the Philippines
  bio text,
  primary_type person_type not null default 'friends',
  open_to_friends boolean not null default true,
  open_to_dating boolean not null default false,
  -- dating layer only; both columns are withheld from public_profiles
  gender gender_t,
  birth_year int check (birth_year between 1900 and extract(year from now())::int - 18),
  -- 0-3. How far this person's pin sits from their real position. Only ever widens
  -- the 200-400 m floor, never tightens it. The server applies it, not the client.
  privacy_band smallint not null default 0 check (privacy_band between 0 and 3),
  is_new_arrival boolean not null default false,
  is_verified boolean not null default false,
  is_visible boolean not null default false,   -- hidden until they say yes
  exact_location geography(point, 4326),        -- NEVER exposed
  approx_location geography(point, 4326),       -- jittered 200–400 m, stable
  updated_at timestamptz not null default now()
);

-- ---------- events (food share is one category) ----------
create type event_category as enum ('food_share','birthday','karaoke','sports','church','outdoors','gathering');

create table events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references profiles(id) on delete cascade,
  category event_category not null default 'gathering',
  title text not null,                              -- for food_share: the dish
  description text,
  starts_at timestamptz not null,
  venue text,
  open_to_everyone boolean not null default true,
  seats_total int check (seats_total between 1 and 200),   -- null = unlimited
  sabit_open boolean not null default false,        -- host opens the queue once the seats go

  exact_location geography(point, 4326) not null,   -- NEVER exposed
  approx_location geography(point, 4326) not null,
  address text,                                     -- released only to confirmed guests
  created_at timestamptz not null default now()
);

-- ---------- joining: sakay / sabit ----------
create type rsvp_status as enum ('pending','confirmed','declined','sabit');   -- sabit = waitlist

create table rsvps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  status rsvp_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (user_id, event_id)
);

-- ---------- businesses (public: exact is fine) ----------
create type business_category as enum ('restaurant','grocery','bakery','remittance','salon','other');

create table businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete set null,   -- claimed listings
  name text not null,
  category business_category not null default 'other',
  description text,
  address text,
  hours text,
  is_filipino_owned boolean not null default true,
  location geography(point, 4326) not null,
  created_at timestamptz not null default now()
);

-- ---------- feed ----------
create table posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles(id) on delete cascade,
  body text not null check (length(body) <= 2000),
  media jsonb not null default '[]',      -- [{type:'image'|'video', url, poster?, alt?}], max 4 images or 1 video; files in Supabase Storage bucket "posts"
  link jsonb,                             -- {url, title, description?, image?, site?} — fetched server-side (unfurl edge function)
  event_id uuid references events(id) on delete set null,
  business_id uuid references businesses(id) on delete set null,
  created_at timestamptz not null default now(),
  check (jsonb_array_length(media) <= 4)
);
create index posts_created_idx on posts (created_at desc);

create table post_kapits (               -- the "kapit" reaction on a post
  post_id uuid references posts(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (post_id, user_id)
);
create table post_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  body text not null check (length(body) <= 1000),
  created_at timestamptz not null default now()
);

-- Storage: create a public bucket "posts" (images ≤10 MB, video ≤100 MB); RLS on storage.objects: insert where owner = auth.uid().

-- kapits: a confirmed connection between two people (the verb, as a table)
create table kapits (
  user_id uuid references profiles(id) on delete cascade,
  kapit_id uuid references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (user_id, kapit_id)
);

-- ---------- chat ----------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references events(id) on delete cascade,   -- a thread spins up per event
  created_at timestamptz not null default now()
);
create table conversation_members (
  conversation_id uuid references conversations(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (conversation_id, user_id)
);
create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  sent_at timestamptz not null default now()
);

-- ---------- safety ----------
create type report_kind as enum ('person','event','business','thread');

-- Mirrors REPORT_REASONS in src/lib/safety.ts.
create type report_reason as enum ('harassment','fake','scam','inappropriate','safety','other');

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id) on delete cascade,
  kind report_kind not null,
  /* The thing reported: a profile, event, business or conversation id. Not a FK,
     because it points at four different tables. */
  subject_id uuid not null,
  /* Who it's really about, so a moderator sees a person behind an event report.
     Null for a business, which has no owner in the app's model. */
  reported_user_id uuid references profiles(id) on delete set null,
  reason report_reason not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index reports_subject_idx on reports (kind, subject_id);
create index reports_user_idx on reports (reported_user_id, created_at desc);

create table blocks (
  user_id uuid references profiles(id) on delete cascade,
  blocked_user_id uuid references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_user_id),
  constraint no_self_block check (user_id <> blocked_user_id)
);
create index blocks_reverse_idx on blocks (blocked_user_id);

/*
 * The whole point of blocking, and the half the client cannot do.
 *
 * True when EITHER side has blocked the other. Security definer is not laziness
 * here: the RLS policy on blocks only lets you see rows you created, which is
 * correct — nobody should be able to discover that they have been blocked. But
 * the filter has to read the rows pointing AT you, so it needs to see past that
 * policy. It returns a boolean and never the row, so nothing leaks.
 */
create or replace function blocked_with(other uuid)
  returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from blocks b
    where (b.user_id = auth.uid() and b.blocked_user_id = other)
       or (b.user_id = other and b.blocked_user_id = auth.uid())
  )
$$;

-- ---------- jitter: 200–400 m, seeded by the row id so it never wanders ----------
-- Mirrors jitter() in src/lib/geo.ts. Band widens the offset; both the distance and
-- the BEARING are hashed from (seed, band), so moving the scale sends the pin in an
-- unrelated direction too. If only the distance changed, two observed pins would lie
-- on one ray from the real position and could be solved back to it.
create or replace function jitter_point(p geography, seed uuid, band smallint default 0) returns geography language sql immutable as $$
  with b as (
    select (array[200, 400, 800, 1600])[band + 1] as lo,
           (array[400, 800, 1600, 3200])[band + 1] as hi,
           md5(seed::text || ':' || band::text) as h
  )
  select st_project(
    p::geography,
    lo + (('x' || substr(h, 1, 8))::bit(32)::int & 2147483647) % (hi - lo),   -- distance m
    radians((('x' || substr(h, 9, 8))::bit(32)::int & 2147483647) % 360)      -- bearing
  )::geography from b
$$;

create or replace function set_approx() returns trigger language plpgsql as $$
declare
  band smallint;
begin
  if new.exact_location is null then
    return new;
  end if;

  -- A profile carries its own band. An event has none, and must not: a meal is
  -- usually at the host's home, so it inherits the host's band. Otherwise a host
  -- who widened their own pin would be handed back by the table they set.
  if tg_table_name = 'profiles' then
    band := coalesce(new.privacy_band, 0::smallint);
  else
    select coalesce(p.privacy_band, 0::smallint) into band from profiles p where p.id = new.host_id;
    band := coalesce(band, 0::smallint);
  end if;

  new.approx_location := jitter_point(new.exact_location, new.id, band);
  return new;
end $$;
-- privacy_band is in the list on purpose: widening your band has to move your pin,
-- and without it the trigger only fires when the position itself changes.
create trigger profiles_approx before insert or update of exact_location, privacy_band on profiles for each row execute function set_approx();
create trigger events_approx   before insert or update of exact_location on events   for each row execute function set_approx();

-- ---------- what the client reads: views with NO exact columns ----------
create view public_profiles as
  select id, display_name, photo_url, region_ph, bio, primary_type, open_to_friends, open_to_dating,
         is_new_arrival, is_verified,
         st_x(approx_location::geometry) as approx_lng, st_y(approx_location::geometry) as approx_lat
  from profiles where is_visible and not blocked_with(id);

-- Gender and age are deliberately absent from public_profiles above. They are served
-- only here, and only to a viewer who has opted into dating themselves, which is the
-- same rule the dating badge follows. Enforcing it in SQL means the UI cannot leak it.
create view public_dating_profiles as
  select p.id, p.gender, p.birth_year,
         extract(year from now())::int - p.birth_year as age
  from profiles p
  where p.is_visible
    and p.open_to_dating
    and not blocked_with(p.id)
    and exists (select 1 from profiles me where me.id = auth.uid() and me.open_to_dating);

create view public_events as
  select e.id, e.host_id, e.category, e.title, e.description, e.starts_at, e.venue, e.open_to_everyone, e.seats_total,
         (select count(*) from rsvps r where r.event_id = e.id and r.status = 'confirmed')::int as seats_taken,
         e.sabit_open,
         (e.starts_at::date = (now() at time zone 'utc')::date) as is_live,
         st_x(e.approx_location::geometry) as approx_lng, st_y(e.approx_location::geometry) as approx_lat
  from events e
  where e.starts_at > now() - interval '3 hours'
    and not blocked_with(e.host_id);

create view public_businesses as
  select id, name, category, description, address, hours, is_filipino_owned,
         st_x(location::geometry) as lng, st_y(location::geometry) as lat
  from businesses;

-- address only for confirmed guests (or the host)
create or replace function event_address(p_event uuid) returns text language sql security definer stable as $$
  select e.address from events e
  where e.id = p_event
    and (e.host_id = auth.uid()
         or exists (select 1 from rsvps r where r.event_id = e.id and r.user_id = auth.uid() and r.status = 'confirmed'))
$$;

-- ---------- the only way a real coordinate enters the database ----------
/*
 * The client cannot write exact_location directly: geography is awkward over
 * PostgREST, and more to the point a column the browser composes is a column
 * the browser can get wrong. This takes two numbers, validates them, and writes
 * only to the caller's own row. The trigger jitters the result on the way in,
 * so approx_location is never something the client supplies.
 */
create or replace function set_my_location(lng double precision, lat double precision)
  returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if lng is null or lat is null or lng < -180 or lng > 180 or lat < -90 or lat > 90 then
    raise exception 'coordinates out of range';
  end if;
  update profiles
     set exact_location = st_setsrid(st_makepoint(lng, lat), 4326)::geography
   where id = auth.uid();
end $$;

revoke execute on function set_my_location(double precision, double precision) from public, anon;
grant execute on function set_my_location(double precision, double precision) to authenticated;

-- ---------- a new account gets a profile ----------
/*
 * Supabase writes to auth.users; the app reads profiles. Without this they
 * drift, and a brand new account has no row to be visible, hosting or blocked
 * from — every query about them returns nothing and the app looks broken.
 *
 * Security definer because the trigger runs as the signing-up user, who has no
 * rights on profiles yet: their own RLS policy needs the row to exist first.
 *
 * A name is taken from whatever the provider gave us, falling back to the part
 * of the email before the @. It is a starting point, not a decision: the person
 * edits it on their profile, so this must never overwrite an existing row.
 */
create or replace function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, photo_url)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Kababayan'
    ),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function handle_new_user();

-- ---------- RLS ----------
alter table profiles enable row level security;
alter table events enable row level security;
alter table businesses enable row level security;
alter table posts enable row level security;
alter table kapits enable row level security;
alter table post_kapits enable row level security;
alter table post_replies enable row level security;
alter table rsvps enable row level security;
alter table messages enable row level security;
alter table conversation_members enable row level security;
alter table reports enable row level security;
alter table blocks enable row level security;

create policy "own profile" on profiles for all using (id = auth.uid()) with check (id = auth.uid());
-- everyone else reads profiles ONLY through public_profiles (no direct select policy on the table)

create policy "events: host manages" on events for all using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "businesses: read" on businesses for select using (true);
create policy "businesses: owner manages" on businesses for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "posts: read" on posts for select using (not blocked_with(posts.author_id));
create policy "posts: own" on posts for all using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "post_kapits: read" on post_kapits for select using (true);
create policy "post_kapits: own" on post_kapits for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "post_replies: read" on post_replies for select using (true);
create policy "post_replies: own" on post_replies for all using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "kapits: either side" on kapits for all
  using ((user_id = auth.uid() or kapit_id = auth.uid()) and not blocked_with(case when user_id = auth.uid() then kapit_id else user_id end))
  with check (user_id = auth.uid() and not blocked_with(kapit_id));
create policy "rsvps: own"  on rsvps for all using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and not exists (select 1 from events e where e.id = rsvps.event_id and blocked_with(e.host_id)));
create policy "rsvps: host sees" on rsvps for select using (
  exists (select 1 from events e where e.id = rsvps.event_id and e.host_id = auth.uid()));
-- Reading stays simple: you see a conversation you belong to. Writing is where a
-- block has to bite, so a blocked pair cannot keep talking through an old thread.
create policy "messages: members" on messages for select using (
  exists (select 1 from conversation_members cm where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid()));
create policy "messages: send" on messages for insert with check (
  sender_id = auth.uid()
  and exists (select 1 from conversation_members cm where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid())
  and not exists (
    select 1 from conversation_members other
    where other.conversation_id = messages.conversation_id
      and other.user_id <> auth.uid()
      and blocked_with(other.user_id)));
create policy "members: self" on conversation_members for select using (user_id = auth.uid());
-- File and forget: you can report, but you cannot read the reports table back,
-- including your own. Moderation reads it with the service role, never the client.
create policy "reports: file" on reports for insert with check (reporter_id = auth.uid());
create policy "blocks: own" on blocks for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public_profiles, public_events, public_businesses to anon, authenticated;
grant select on public_dating_profiles to authenticated;
grant execute on function blocked_with(uuid) to anon, authenticated;
