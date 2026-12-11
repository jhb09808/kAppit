import { useSyncExternalStore } from "react";
import { events as seedEvents, people } from "./seed";

/** Everything the viewer has done to other people: kapits, seats taken, and threads.
 *  Device-local until auth lands, same shape as settings.ts. */

/** The signed-in viewer. Becomes the Supabase auth user id once auth exists. */
export const ME = "p4";

export type KapitState = "sent" | "mutual";
/** A seat is requested, then the host confirms. The address only appears once confirmed. */
export type SeatState = "pending" | "confirmed" | "sabit";
/** A thread you opened with a stranger is pending until they accept it. */
export type ThreadStatus = "accepted" | "pending";

export interface Message {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
}

export interface Thread {
  id: string;
  kind: "event" | "dm";
  /** event threads: everyone with a seat can talk, no kapit needed */
  event_id?: string;
  /** dm: the other person */
  with_id?: string;
  status: ThreadStatus;
  started_by: string;
  messages: Message[];
  read_at: string | null;
}

export interface Social {
  kapits: Record<string, KapitState>;
  seats: Record<string, SeatState>;
  /** The host's answer when their event filled up. Absent means they haven't been asked yet.
   *  Lives here rather than on the event because Map and Events each hold their own copy. */
  sabitAsk: Record<string, boolean>;
  threads: Thread[];
}

const KEY = "kappit.social";

const ago = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();

/** A little history so Chats isn't empty on a first run. Replaced by Supabase later. */
const SEED: Social = {
  kapits: { p1: "mutual", p2: "mutual", p8: "sent" },
  seats: { e1: "pending" },
  sabitAsk: {},
  threads: [
    {
      id: "t1", kind: "event", event_id: "e1", status: "accepted", started_by: "p2", read_at: null,
      messages: [
        { id: "m1", author_id: "p2", body: "Pot's on. There's rice, just bring yourself.", created_at: ago(95) },
        { id: "m2", author_id: ME, body: "Sakay! What time should I get there?", created_at: ago(88) },
        { id: "m3", author_id: "p2", body: "Seven is good. I'll send the address once everyone's confirmed.", created_at: ago(80) },
      ],
    },
    {
      id: "t2", kind: "dm", with_id: "p1", status: "accepted", started_by: "p1", read_at: null,
      messages: [
        { id: "m4", author_id: "p1", body: "Hoy kababayan! Saw you're from Camarines Sur too.", created_at: ago(420) },
        { id: "m5", author_id: ME, body: "Pili! Small world. How long have you been here?", created_at: ago(400) },
        { id: "m6", author_id: "p1", body: "Three years. Let me know if you ever need a ride to the market.", created_at: ago(395) },
      ],
    },
    {
      id: "t3", kind: "dm", with_id: "p8", status: "pending", started_by: "p8", read_at: null,
      messages: [
        { id: "m7", author_id: "p8", body: "Hey, saw you play ball. We run pickup at the park on Thursdays if you want in.", created_at: ago(1500) },
      ],
    },
  ],
};

let state: Social = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...SEED, ...JSON.parse(raw) } : SEED;
  } catch { return SEED; }
})();

const subs = new Set<() => void>();
function commit(next: Social) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}

export function useSocial() {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);
}

/* ---------- names ---------- */

export function nameOf(id: string): string {
  if (id === ME) return "You";
  return people.find((p) => p.id === id)?.display_name ?? "Someone";
}

export function threadTitle(t: Thread): string {
  if (t.kind === "event") {
    const e = seedEvents.find((x) => x.id === t.event_id);
    return e ? e.title : "Event";
  }
  return nameOf(t.with_id ?? "");
}

/** Who you're actually talking to, for the avatar and the subtitle. */
export function threadWith(t: Thread): string {
  if (t.kind === "dm") return t.with_id ?? "";
  const e = seedEvents.find((x) => x.id === t.event_id);
  return e?.host_id ?? "";
}

/* ---------- kapit ---------- */

export function kapitState(personId: string): KapitState | null {
  return state.kapits[personId] ?? null;
}

export function kapit(personId: string) {
  if (state.kapits[personId]) return;
  commit({ ...state, kapits: { ...state.kapits, [personId]: "sent" } });
}

/* ---------- seats ---------- */

export function seatState(eventId: string): SeatState | null {
  return state.seats[eventId] ?? null;
}

/** Sakay na. Holds a seat and opens the event thread. The address stays hidden
 *  until the host confirms, which is the whole point. */
export function sakay(eventId: string): string {
  const id = ensureEventThread(eventId);
  if (!state.seats[eventId]) commit({ ...state, seats: { ...state.seats, [eventId]: "pending" } });
  return id;
}

/** The meal is full, so hang on the outside and wait for a seat to open. */
export function sabit(eventId: string) {
  if (state.seats[eventId]) return;
  commit({ ...state, seats: { ...state.seats, [eventId]: "sabit" } });
}

/** Where you are in the sabit line. Seeded while there's no server to ask. */
export function sabitPlace(eventId: string): number {
  let h = 0;
  for (const ch of eventId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 3) + 1;
}

/* ---------- the sabit queue, opened by the host ---------- */

/** What the host decided, or undefined if the question hasn't been put to them. */
export function sabitDecision(eventId: string): boolean | undefined {
  return state.sabitAsk[eventId];
}

export function openSabitList(eventId: string) {
  commit({ ...state, sabitAsk: { ...state.sabitAsk, [eventId]: true } });
}

export function closeSabitList(eventId: string) {
  commit({ ...state, sabitAsk: { ...state.sabitAsk, [eventId]: false } });
}

/** The host's decision wins over whatever the record shipped with. */
export function sabitIsOpen(e: { id: string; sabit_open: boolean }, s: Social): boolean {
  const d = s.sabitAsk[e.id];
  return d === undefined ? e.sabit_open : d;
}

/** A full meal the viewer hosts, with the sabit question still unanswered. */
export function needsSabitDecision(e: { id: string; host_id: string; seats_total: number | null; seats_taken: number; sabit_open: boolean }, s: Social): boolean {
  if (e.host_id !== ME || e.seats_total == null) return false;
  if (e.seats_taken < e.seats_total) return false;
  return s.sabitAsk[e.id] === undefined && !e.sabit_open;
}

/* ---------- threads ---------- */

export function threadById(id: string): Thread | undefined {
  return state.threads.find((t) => t.id === id);
}

export function ensureEventThread(eventId: string): string {
  const found = state.threads.find((t) => t.kind === "event" && t.event_id === eventId);
  if (found) return found.id;
  const t: Thread = {
    id: `t${Date.now()}`, kind: "event", event_id: eventId,
    status: "accepted", started_by: ME, messages: [], read_at: new Date().toISOString(),
  };
  commit({ ...state, threads: [t, ...state.threads] });
  return t.id;
}

/** A stranger gets one message request; a mutual kapit gets a normal thread. */
export function ensureDm(personId: string): string {
  const found = state.threads.find((t) => t.kind === "dm" && t.with_id === personId);
  if (found) return found.id;
  const t: Thread = {
    id: `t${Date.now()}`, kind: "dm", with_id: personId,
    status: state.kapits[personId] === "mutual" ? "accepted" : "pending",
    started_by: ME, messages: [], read_at: new Date().toISOString(),
  };
  commit({ ...state, threads: [t, ...state.threads] });
  return t.id;
}

export function send(threadId: string, body: string) {
  const text = body.trim();
  if (!text) return;
  const msg: Message = { id: `m${Date.now()}`, author_id: ME, body: text, created_at: new Date().toISOString() };
  commit({
    ...state,
    threads: state.threads.map((t) => t.id === threadId
      ? { ...t, messages: [...t.messages, msg], read_at: new Date().toISOString() }
      : t),
  });
}

export function acceptThread(threadId: string) {
  commit({ ...state, threads: state.threads.map((t) => t.id === threadId ? { ...t, status: "accepted" as ThreadStatus } : t) });
}

export function ignoreThread(threadId: string) {
  commit({ ...state, threads: state.threads.filter((t) => t.id !== threadId) });
}

export function markRead(threadId: string) {
  const t = state.threads.find((x) => x.id === threadId);
  if (!t || t.messages.length === 0) return;
  const last = t.messages[t.messages.length - 1].created_at;
  if (t.read_at === last) return;
  commit({ ...state, threads: state.threads.map((x) => x.id === threadId ? { ...x, read_at: last } : x) });
}

export function isUnread(t: Thread): boolean {
  const last = t.messages[t.messages.length - 1];
  return !!last && last.author_id !== ME && t.read_at !== last.created_at;
}

export function lastAt(t: Thread): number {
  const last = t.messages[t.messages.length - 1];
  return last ? new Date(last.created_at).getTime() : 0;
}

/* ---------- blocking ---------- */

/**
 * Blocking someone has to actually undo the relationship, not just hide it. A kapit
 * you can't see is still a kapit; a seat at their table still has your name on it.
 * Called from the block action, never on its own.
 */
export function severTies(personId: string) {
  const theirEvents = new Set(seedEvents.filter((e) => e.host_id === personId).map((e) => e.id));

  const kapits = { ...state.kapits };
  delete kapits[personId];

  const seats = { ...state.seats };
  for (const id of theirEvents) delete seats[id];

  const threads = state.threads.filter((t) =>
    t.kind === "dm" ? t.with_id !== personId : !theirEvents.has(t.event_id ?? ""));

  commit({ ...state, kapits, seats, threads });
}
