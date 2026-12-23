import { useCallback, useEffect, useMemo, useState } from "react";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";
import { events as seedEvents } from "./seed";
import {
  ME, isUnread, lastAt, markRead as markReadSeed, nameOf, send as sendSeed,
  threadTitle, threadWith, useSocial, type Thread,
} from "./social";

/**
 * Threads that live in the database, and one shape for the screens to draw.
 *
 * Both chat surfaces used to read social.ts directly, which meant two copies of
 * the same sort, the same unread test and the same title logic. They now both
 * render ChatRow, and this file is the only place that knows whether the rows
 * came from Postgres or from the seed store.
 *
 * The three tiers live in the database (20261223180000_messages.sql), not here.
 * The client shows what it is told: `canSend` false and `isRequest` true mean a
 * request is outstanding, and the compose box says so.
 */

export class MessageError extends Error {}
const clean = (m: string) => m.replace(/^.*?:\s*/, "");

export type AvatarKind = "dm" | "event" | "food";

export interface ChatRow {
  id: string;
  title: string;
  subtitle: string;
  avatar: AvatarKind;
  initials: string;
  lastBody: string | null;
  lastFromMe: boolean;
  lastAt: string | null;
  unread: number;
  isRequest: boolean;
  otherId: string | null;
  otherName: string | null;
  eventId: string | null;
}

export interface ChatMessage {
  id: string;
  body: string;
  sentAt: string;
  mine: boolean;
  senderId: string;
  senderName: string | null;
}

const initialsOf = (name: string) =>
  name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

interface ThreadRow {
  id: string;
  event_id: string | null;
  event_title: string | null;
  other_id: string | null;
  other_name: string | null;
  other_photo: string | null;
  last_body: string | null;
  last_at: string | null;
  last_sender: string | null;
  unread: number;
  is_request: boolean;
}

function fromServer(r: ThreadRow, uid: string): ChatRow {
  const name = r.other_name ?? "A kababayan";
  return {
    id: r.id,
    title: r.event_id ? (r.event_title ?? "Event thread") : name,
    subtitle: r.event_id ? "Event thread" : r.is_request ? "Message request" : "Direct message",
    // The category is not on the view, so an event thread is flan rather than
    // vermilion. Worth a join later; not worth a second query now.
    avatar: r.event_id ? "event" : "dm",
    initials: initialsOf(r.event_id ? (r.event_title ?? "Event") : name),
    lastBody: r.last_body,
    lastFromMe: r.last_sender === uid,
    lastAt: r.last_at,
    unread: Number(r.unread ?? 0),
    isRequest: !!r.is_request,
    otherId: r.other_id,
    otherName: r.other_name,
    eventId: r.event_id,
  };
}

function fromSeed(t: Thread): ChatRow {
  const last = t.messages[t.messages.length - 1];
  const e = t.event_id ? seedEvents.find((x) => x.id === t.event_id) : undefined;
  return {
    id: t.id,
    title: threadTitle(t),
    subtitle: t.kind === "event"
      ? (e ? `Event thread · ${nameOf(e.host_id)} hosting` : "Event thread")
      : t.status === "pending" ? "Message request" : "Direct message",
    avatar: t.kind === "dm" ? "dm" : e?.category === "food_share" ? "food" : "event",
    initials: initialsOf(nameOf(threadWith(t))),
    lastBody: last?.body ?? null,
    lastFromMe: last?.author_id === ME,
    lastAt: last?.created_at ?? null,
    unread: isUnread(t) ? 1 : 0,
    isRequest: t.status === "pending" && t.started_by !== ME,
    otherId: threadWith(t),
    otherName: nameOf(threadWith(t)),
    eventId: t.event_id ?? null,
  };
}

/** Every thread you are in, newest first, in one shape whatever the source. */
export function useChatRows() {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const social = useSocial();
  const [rows, setRows] = useState<ChatRow[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase || !uid) return;
    let alive = true;
    supabase.from("my_threads").select("*").then(({ data }) => {
      if (alive && data) setRows((data as ThreadRow[]).map((r) => fromServer(r, uid)));
    });
    return () => { alive = false; };
  }, [live, uid, tick]);

  // A new message anywhere reorders the list and moves an unread count, so the
  // subscription is on the table rather than on one thread.
  useEffect(() => {
    if (!live || !supabase) return;
    const ch = supabase
      .channel("threads")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, refresh)
      .subscribe();
    return () => { supabase?.removeChannel(ch); };
  }, [live, refresh]);

  const seedRows = useMemo(
    () => [...social.threads].sort((a, b) => lastAt(b) - lastAt(a)).map(fromSeed),
    [social.threads],
  );

  return { rows: live ? rows : seedRows, live, refresh };
}

/** One thread: its messages, and whether you are allowed to add to it. */
export function useChatThread(id: string | undefined) {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const social = useSocial();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase || !id || !uid) { setMessages([]); return; }
    let alive = true;
    supabase.from("thread_messages").select("*")
      .eq("conversation_id", id).order("sent_at", { ascending: true })
      .then(({ data }) => {
        if (!alive || !data) return;
        setMessages((data as {
          id: string; sender_id: string; body: string; sent_at: string; display_name: string | null;
        }[]).map((m) => ({
          id: m.id, body: m.body, sentAt: m.sent_at,
          mine: m.sender_id === uid, senderId: m.sender_id, senderName: m.display_name,
        })));
      });
    return () => { alive = false; };
  }, [live, id, uid, tick]);

  useEffect(() => {
    if (!live || !supabase || !id) return;
    const ch = supabase
      .channel(`thread:${id}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` },
        refresh)
      .subscribe();
    return () => { supabase?.removeChannel(ch); };
  }, [live, id, refresh]);

  const seedThread = id ? social.threads.find((t) => t.id === id) : undefined;
  const seedMessages: ChatMessage[] = useMemo(
    () => (seedThread?.messages ?? []).map((m) => ({
      id: m.id, body: m.body, sentAt: m.created_at,
      mine: m.author_id === ME, senderId: m.author_id, senderName: nameOf(m.author_id),
    })),
    [seedThread],
  );

  return { messages: live ? messages : seedMessages, live, refresh };
}

// ---------- the verbs ----------

export async function openDm(personId: string): Promise<string> {
  if (!supabase) throw new MessageError("No backend configured.");
  const { data, error } = await supabase.rpc("open_dm", { p_person: personId });
  if (error) throw new MessageError(clean(error.message));
  return data as string;
}

export async function openEventThread(eventId: string): Promise<string> {
  if (!supabase) throw new MessageError("No backend configured.");
  const { data, error } = await supabase.rpc("event_thread", { p_event: eventId });
  if (error) throw new MessageError(clean(error.message));
  return data as string;
}

export async function sendMessage(conversationId: string, body: string): Promise<void> {
  if (!supabase) throw new MessageError("No backend configured.");
  const { error } = await supabase.rpc("send_message", { p_conv: conversationId, p_body: body });
  if (error) throw new MessageError(clean(error.message));
}

export async function markThreadRead(conversationId: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc("mark_read", { p_conv: conversationId });
}

/** Seed mode keeps its own verbs, so one call site serves both. */
export function sendEither(live: boolean, conversationId: string, body: string): Promise<void> {
  if (live) return sendMessage(conversationId, body);
  sendSeed(conversationId, body);
  return Promise.resolve();
}

export function markReadEither(live: boolean, conversationId: string): void {
  if (live) void markThreadRead(conversationId);
  else markReadSeed(conversationId);
}
