import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";
import type { MapItem } from "./types";

/**
 * Blocking and reporting.
 *
 * Blocking is silent: the blocked person is never told, and from your side they
 * stop existing — their pin, their rows, their events, their threads. Both
 * halves are now enforced in Postgres. `public_profiles` excludes anyone
 * `blocked_with()` is true for, so you vanish from their map at the same moment
 * they vanish from yours, and a trigger on `blocks` drops the kapit, releases
 * the seats and deletes the thread.
 *
 * Reports are filed and never read back. The policy on the table allows an
 * insert and no select at all, including of your own reports, which is
 * deliberate: moderation reads them with the service role. So there is no
 * "your reports" screen to build, and nothing here fetches one.
 *
 * The localStorage store below is the seed-mode path, kept so the app still
 * runs with no keys.
 */

export type ReportKind = "person" | "event" | "business" | "thread";

export const REPORT_REASONS = [
  { id: "harassment", label: "Harassment or abuse", blocks: true },
  { id: "fake", label: "Fake profile or impersonation", blocks: true },
  { id: "scam", label: "Spam or a scam", blocks: true },
  { id: "inappropriate", label: "Inappropriate content", blocks: false },
  { id: "safety", label: "Safety concern", blocks: true },
  { id: "other", label: "Something else", blocks: false },
] as const;

export type ReasonId = (typeof REPORT_REASONS)[number]["id"];

export interface Report {
  id: string;
  kind: ReportKind;
  subject_id: string;       // the person, event, business or thread reported
  /** Who it's really about. For an event that's the host, so a block has someone to land on. */
  person_id: string | null;
  reason: ReasonId;
  note: string;
  created_at: string;
}

const KEY = "kappit.reports";

let reports: Report[] = (() => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Report[]; } catch { return []; }
})();
const subs = new Set<() => void>();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(reports)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}

export function useReports() {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => reports);
}

export function fileReport(r: Omit<Report, "id" | "created_at">) {
  reports = [...reports, { ...r, id: `r${Date.now()}`, created_at: new Date().toISOString() }];
  save();
}

// ---------- the live path ----------

/** Who you have blocked, with enough about them to recognise the row. */
export interface BlockedPerson {
  person_id: string;
  created_at: string;
  display_name: string | null;
  photo_url: string | null;
  region_ph: string | null;
}

export class SafetyError extends Error {}
const clean = (m: string) => m.replace(/^.*?:\s*/, "");

export function useBlocks() {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const [people, setPeople] = useState<BlockedPerson[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase) { setPeople([]); return; }
    let alive = true;
    supabase.from("blocked_people").select("*").then(({ data }) => {
      if (alive && data) setPeople(data as BlockedPerson[]);
    });
    return () => { alive = false; };
  }, [live, uid, tick]);

  return { people, ids: people.map((p) => p.person_id), refresh, live };
}

export async function blockPerson(personId: string): Promise<void> {
  if (!supabase) throw new SafetyError("No backend configured.");
  const { data: me } = await supabase.auth.getUser();
  if (!me.user) throw new SafetyError("Sign in first.");
  const { error } = await supabase.from("blocks")
    .insert({ user_id: me.user.id, blocked_user_id: personId });
  // Blocking someone already blocked is not a failure, it is a no-op.
  if (error && error.code !== "23505") throw new SafetyError(clean(error.message));
}

export async function unblockPerson(personId: string): Promise<void> {
  if (!supabase) throw new SafetyError("No backend configured.");
  const { error } = await supabase.from("blocks").delete().eq("blocked_user_id", personId);
  if (error) throw new SafetyError(clean(error.message));
}

export async function fileReportLive(r: Omit<Report, "id" | "created_at">): Promise<void> {
  if (!supabase) throw new SafetyError("No backend configured.");
  const { data: me } = await supabase.auth.getUser();
  if (!me.user) throw new SafetyError("Sign in first.");
  const { error } = await supabase.from("reports").insert({
    reporter_id: me.user.id,
    kind: r.kind,
    subject_id: r.subject_id,
    reported_user_id: r.person_id,
    reason: r.reason,
    note: r.note,
  });
  if (error) throw new SafetyError(clean(error.message));
}

/** Whether this reason should pre-tick "also block". Harassment should not need a second decision. */
export const reasonBlocks = (id: ReasonId) => REPORT_REASONS.find((r) => r.id === id)?.blocks ?? false;

/**
 * One rule for everything on the map and in the boards: a blocked person takes
 * their events with them. Businesses have no owner in the model, so they are
 * reportable but not blockable.
 */
export function hiddenByBlock(it: MapItem, blocked: string[]): boolean {
  if (blocked.length === 0) return false;
  if (it.kind === "person") return blocked.includes(it.data.id);
  if (it.kind === "event") return blocked.includes(it.data.host_id);
  return false;
}

/** The person a given item would block, or null when there is nobody to block. */
export function blockTarget(it: MapItem): { id: string; name: string } | null {
  if (it.kind === "person") return { id: it.data.id, name: it.data.display_name };
  if (it.kind === "event" && it.data.host) return { id: it.data.host_id, name: it.data.host.display_name };
  return null;
}
