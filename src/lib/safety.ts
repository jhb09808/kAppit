import { useSyncExternalStore } from "react";
import type { MapItem } from "./types";

/**
 * Blocking and reporting.
 *
 * Blocking is silent and one-directional in intent: the blocked person is never
 * told, and from your side they stop existing — their pin, their rows, their
 * events, their threads. The reverse (you vanishing from their map) can only be
 * enforced on the server, so it lands with the Supabase RLS policies. Until then
 * this is honest about what it is: a local filter.
 *
 * Reports are kept locally too, for the same reason. The shape is the one the
 * reports table will take, so moving them is a transport change, not a rewrite.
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
