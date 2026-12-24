-- Rate limits.
--
-- The calendar entry said "rate limiting on signup: nothing stops scripted
-- account creation", and signup is only half of it. Stopping accounts being
-- made is a captcha's job and it happens before Postgres ever hears about it.
-- What the database can do is make an account that did get made worth very
-- little, which is the half that still works when the captcha is beaten.
--
-- So: limits on the things a script would actually want to do at volume, and a
-- tighter set for the first hour of an account's life, because a real person
-- who just joined sends a handful of messages and a script sends a thousand.
--
-- The counts come from the tables themselves rather than a counter table.
-- kapits, messages, events and reports all carry a timestamp already, a
-- counter would be a second source of truth, and at these volumes the index
-- scan is nothing.

-- ---------- when an account started ----------

-- profiles had no created_at, so there was no way to ask how new an account
-- is. Backfilled from auth.users, which has known it all along.
alter table profiles add column if not exists created_at timestamptz not null default now();

update profiles p
   set created_at = u.created_at
  from auth.users u
 where u.id = p.id and p.created_at > u.created_at;

create index if not exists kapits_rate_idx on kapits (user_id, created_at desc);
create index if not exists messages_rate_idx on messages (sender_id, sent_at desc);
create index if not exists events_rate_idx on events (host_id, created_at desc);
create index if not exists reports_rate_idx on reports (reporter_id, created_at desc);

-- ---------- the limits ----------

/*
 * Returns the ceiling for one action, given how old the account is.
 *
 * The first hour is deliberately tight. Every number here is well above what
 * someone joining a community app does on their first evening and well below
 * what makes a scripted account worth running. They are judgement, not
 * measurement: revisit them once the beta has produced real numbers, and
 * expect the first-hour message limit to be the one that annoys a real person
 * first.
 */
create or replace function rate_ceiling(p_action text, p_fresh boolean)
  returns int language sql immutable as $$
  select case p_action
    when 'kapit'   then case when p_fresh then  5 else  30 end   -- per hour
    when 'message' then case when p_fresh then 15 else  90 end   -- per hour
    when 'event'   then case when p_fresh then  1 else   5 end   -- per day
    when 'report'  then case when p_fresh then  3 else  15 end   -- per day
  end
$$;

create or replace function too_many(p_action text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare
  fresh boolean;
  used int;
  ceiling int;
begin
  select created_at > now() - interval '1 hour' into fresh
    from profiles where id = auth.uid();
  if fresh is null then return false; end if;      -- no profile yet: not our call

  ceiling := rate_ceiling(p_action, fresh);
  if ceiling is null then return false; end if;

  if p_action = 'kapit' then
    select count(*) into used from kapits
     where user_id = auth.uid() and created_at > now() - interval '1 hour';
  elsif p_action = 'message' then
    select count(*) into used from messages
     where sender_id = auth.uid() and sent_at > now() - interval '1 hour';
  elsif p_action = 'event' then
    select count(*) into used from events
     where host_id = auth.uid() and created_at > now() - interval '1 day';
  elsif p_action = 'report' then
    select count(*) into used from reports
     where reporter_id = auth.uid() and created_at > now() - interval '1 day';
  else
    return false;
  end if;

  return used >= ceiling;
end $$;

-- ---------- enforcement ----------

-- require_standing already stands in front of kapits, rsvps, events and
-- messages. It gains the count, keyed off which table fired it, so there is
-- still one function deciding whether a write may happen.
create or replace function require_standing() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  p profiles%rowtype;
  action text;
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

  action := case tg_table_name
    when 'kapits' then 'kapit'
    when 'messages' then 'message'
    when 'events' then 'event'
  end;

  if action is not null and too_many(action) then
    raise exception 'slow down, try again a bit later';
  end if;

  return new;
end $$;

-- Reports are not gated by standing, on purpose: a suspended person can still
-- protect themselves. They are still counted, because mass-reporting one
-- person is itself a way to attack them.
create or replace function require_report_rate() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if too_many('report') then
    raise exception 'that is a lot of reports, try again tomorrow';
  end if;
  return new;
end $$;

drop trigger if exists reports_rate on reports;
create trigger reports_rate before insert on reports
  for each row execute function require_report_rate();

-- Blocks are never limited. Someone being harassed by several accounts at once
-- is exactly the person who needs to block quickly, and a block costs nobody
-- anything.

-- Asking one person over and over needs nothing here: kapits is keyed on
-- (user_id, kapit_id), so a second request is the same row, and a decline
-- deliberately reads back as pending so the row never clears for the sender.

grant execute on function too_many(text) to authenticated;
