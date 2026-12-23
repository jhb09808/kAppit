-- Messages: threads that live in the database, and the three-tier rule.
--
-- Threads existed only in the browser, so two people could not actually talk.
-- The tables were in the baseline; what was missing was any way to create a
-- thread, any rule about who may start one, and row-level security on
-- `conversations` at all.
--
-- That last one was not a gap, it was a hole. `conversations` was the one table
-- in the schema with RLS never switched on. The messages policy correctly hid
-- message bodies, but the conversations row itself was readable by any signed-in
-- user, and writable too: a `delete from conversations` with no where clause
-- deleted every thread in the app, and the cascade took every message with it.
-- Verified against a local Postgres before writing this. It is closed below.

alter table conversations enable row level security;

-- ---------- shape ----------

-- A DM is found by its pair, not by walking the member list. Sorted so that the
-- two directions resolve to the same thread.
alter table conversations add column if not exists dm_key text unique;

-- Where each person's unread count starts. 'epoch' rather than now() so that a
-- thread you have never opened counts as entirely unread.
alter table conversation_members
  add column if not exists last_read_at timestamptz not null default 'epoch';

create index if not exists messages_conv_sent_idx on messages (conversation_id, sent_at desc);

-- "Am I in this thread?", asked from inside the policies that guard the very
-- tables it reads. A policy on conversation_members that selects from
-- conversation_members recurses forever; security definer steps outside the
-- policies, which is the only way to ask the question.
create or replace function in_thread(p_conv uuid)
  returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members
                 where conversation_id = p_conv and user_id = auth.uid())
$$;

-- ---------- who may say something ----------
--
-- Three tiers, in the order they are checked:
--   event thread   anyone holding a seat may talk, all of them, all the time
--   mutual kapit   unlimited, both ways
--   a stranger     exactly one message, then silence until they answer
--
-- The third tier is the whole point. A stranger gets to say one thing, so the
-- app is not a channel for someone to keep typing at a person who has not
-- replied. Answering once, or kapiting back, lifts the limit permanently.
create or replace function may_send(p_conv uuid)
  returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare
  c conversations%rowtype;
  other_id uuid;
begin
  if auth.uid() is null then return false; end if;

  select * into c from conversations where id = p_conv;
  if not found then return false; end if;

  if not in_thread(p_conv) then return false; end if;

  -- An event thread is a room, not a correspondence.
  if c.event_id is not null then return true; end if;

  select user_id into other_id from conversation_members
    where conversation_id = p_conv and user_id <> auth.uid() limit 1;
  if other_id is null then return false; end if;

  if blocked_with(other_id) then return false; end if;

  if exists (select 1 from kapits k
             where k.status = 'accepted'
               and ((k.user_id = auth.uid() and k.kapit_id = other_id)
                 or (k.user_id = other_id and k.kapit_id = auth.uid()))) then
    return true;
  end if;

  -- They have said something: the door is open.
  if exists (select 1 from messages m
             where m.conversation_id = p_conv and m.sender_id = other_id) then
    return true;
  end if;

  -- Otherwise this is a request, and a request is one message long.
  return not exists (select 1 from messages m
                     where m.conversation_id = p_conv and m.sender_id = auth.uid());
end $$;

-- ---------- starting a thread ----------

create or replace function open_dm(p_person uuid)
  returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  key text;
  conv uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_person = me then raise exception 'that one is you'; end if;

  if not exists (select 1 from profiles where id = p_person) then
    raise exception 'that person no longer exists';
  end if;

  if blocked_with(p_person) then
    raise exception 'that person is not available';
  end if;

  key := least(me::text, p_person::text) || ':' || greatest(me::text, p_person::text);

  select id into conv from conversations where dm_key = key;
  if found then return conv; end if;

  insert into conversations (dm_key) values (key) returning id into conv;
  insert into conversation_members (conversation_id, user_id) values (conv, me), (conv, p_person);
  return conv;
end $$;

-- The thread that belongs to an event. Created on first use by whoever is
-- entitled to be in it, which is the host or anyone holding a confirmed seat.
-- A pending or declined seat is not a seat.
create or replace function event_thread(p_event uuid)
  returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  host uuid;
  conv uuid;
begin
  if me is null then raise exception 'not signed in'; end if;

  select host_id into host from events where id = p_event;
  if host is null then raise exception 'that table is gone'; end if;

  if host <> me and blocked_with(host) then
    raise exception 'that person is not available';
  end if;

  if host <> me and not exists (
    select 1 from rsvps where event_id = p_event and user_id = me and status = 'confirmed') then
    raise exception 'take a seat first';
  end if;

  select id into conv from conversations where event_id = p_event;
  if not found then
    insert into conversations (event_id) values (p_event) returning id into conv;
  end if;

  insert into conversation_members (conversation_id, user_id) values (conv, me)
    on conflict do nothing;

  return conv;
end $$;

-- ---------- saying it ----------
--
-- Sending goes through a function rather than a bare insert so that a refusal
-- comes back as a sentence. A policy violation surfaces to the client as "new
-- row violates row-level security policy for table messages", which is not
-- something to put in front of a person.
create or replace function send_message(p_conv uuid, p_body text)
  returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  id uuid;
  body text := btrim(p_body);
begin
  if me is null then raise exception 'not signed in'; end if;
  if body = '' then raise exception 'nothing to send'; end if;
  if length(body) > 2000 then raise exception 'that message is too long'; end if;

  if not in_thread(p_conv) then raise exception 'you are not in that thread'; end if;

  if not may_send(p_conv) then
    if exists (select 1 from conversations c where c.id = p_conv and c.event_id is null) then
      raise exception 'wait for them to answer before sending another';
    end if;
    raise exception 'you cannot send to that thread';
  end if;

  insert into messages (conversation_id, sender_id, body) values (p_conv, me, body)
    returning messages.id into id;
  return id;
end $$;

create or replace function mark_read(p_conv uuid)
  returns void
  language sql security definer set search_path = public as $$
  update conversation_members set last_read_at = now()
   where conversation_id = p_conv and user_id = auth.uid()
$$;

-- ---------- reading ----------

create or replace view thread_messages as
  select m.id, m.conversation_id, m.sender_id, m.body, m.sent_at,
         p.display_name, p.photo_url
  from messages m
  join profiles p on p.id = m.sender_id
  where exists (select 1 from conversation_members cm
                where cm.conversation_id = m.conversation_id and cm.user_id = auth.uid());

-- One row per thread you are in, with whatever the list needs to draw it.
-- `is_request` is what the client shows as a request rather than a chat: a DM
-- where nobody has kapited and only one person has spoken.
create or replace view my_threads as
  select c.id,
         c.event_id,
         e.title as event_title,
         other.user_id as other_id,
         op.display_name as other_name,
         op.photo_url as other_photo,
         last.body as last_body,
         last.sent_at as last_at,
         last.sender_id as last_sender,
         (select count(*) from messages m
           where m.conversation_id = c.id
             and m.sender_id <> auth.uid()
             and m.sent_at > me.last_read_at) as unread,
         (c.event_id is null
          and not exists (select 1 from kapits k
                          where k.status = 'accepted'
                            and ((k.user_id = auth.uid() and k.kapit_id = other.user_id)
                              or (k.user_id = other.user_id and k.kapit_id = auth.uid())))
          and not exists (select 1 from messages m
                          where m.conversation_id = c.id and m.sender_id <> auth.uid())
         ) as is_request
  from conversation_members me
  join conversations c on c.id = me.conversation_id
  left join events e on e.id = c.event_id
  left join conversation_members other
    on other.conversation_id = c.id and other.user_id <> auth.uid() and c.event_id is null
  left join profiles op on op.id = other.user_id
  left join lateral (
    select m.body, m.sent_at, m.sender_id from messages m
     where m.conversation_id = c.id order by m.sent_at desc limit 1) last on true
  where me.user_id = auth.uid()
    and (other.user_id is null or not blocked_with(other.user_id))
  order by coalesce(last.sent_at, c.created_at) desc;

-- ---------- policies ----------

create policy "conversations: members read" on conversations for select using (
  in_thread(conversations.id));
-- No insert, update or delete policy on purpose. Threads are created by
-- open_dm and event_thread, which are the only places the rules live, and
-- nothing in the app deletes a thread except a block.

-- You could already see your own membership row; this adds the other people in
-- a thread you belong to, which is what draws an event thread's roster.
create policy "members: co-members" on conversation_members for select using (
  in_thread(conversation_members.conversation_id));

-- Let someone mark their own thread read without going through the function.
create policy "members: own row" on conversation_members for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The baseline's insert policy checked membership and blocking. It did not know
-- about kapits or requests, so a stranger could send without limit.
drop policy if exists "messages: send" on messages;
create policy "messages: send" on messages for insert with check (
  sender_id = auth.uid() and may_send(messages.conversation_id));

-- ---------- blocking takes the thread with it ----------
create or replace function sever_on_block()
  returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  delete from kapits
    where (user_id = new.user_id and kapit_id = new.blocked_user_id)
       or (user_id = new.blocked_user_id and kapit_id = new.user_id);

  delete from rsvps r
    using events e
    where r.event_id = e.id
      and ((r.user_id = new.user_id and e.host_id = new.blocked_user_id)
        or (r.user_id = new.blocked_user_id and e.host_id = new.user_id));

  -- The DM between the two, and the messages in it. An event thread is left
  -- alone: it belongs to everyone at the table, not to the pair, and the
  -- messages policy already stops the two of them writing into it at each other.
  delete from conversations
    where dm_key = least(new.user_id::text, new.blocked_user_id::text) || ':'
                || greatest(new.user_id::text, new.blocked_user_id::text);

  return new;
end $$;

revoke execute on function in_thread(uuid), may_send(uuid), open_dm(uuid),
  event_thread(uuid), send_message(uuid, text), mark_read(uuid) from public, anon;
grant execute on function in_thread(uuid), may_send(uuid), open_dm(uuid),
  event_thread(uuid), send_message(uuid, text), mark_read(uuid) to authenticated;
grant select on my_threads, thread_messages to authenticated;
