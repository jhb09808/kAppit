import { useCallback, useEffect, useState } from "react";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";

/**
 * Moderation, client side.
 *
 * Every rule lives in Postgres: who may read the queue, who may suspend, and
 * which conversation a moderator is allowed to open. Nothing here is a
 * permission check. The screen hides what you cannot do so that you are not
 * offered a button that will fail, which is a different job from stopping you.
 */

export interface ModPerson {
  id: string;
  display_name: string;
  photo_url: string | null;
  suspended_at: string | null;
  suspended_reason: string | null;
  open_reports: number;
  total_reports: number;
  last_report_at: string;
  reasons: string[];
}

export interface ModReport {
  id: string;
  created_at: string;
  kind: "person" | "event" | "business" | "thread";
  reason: string;
  note: string;
  subject_id: string;
  handled_at: string | null;
  resolution: string | null;
  reporter_id: string | null;
  reporter_name: string | null;
  reported_user_id: string | null;
  reported_name: string | null;
  reported_suspended_at: string | null;
  event_title: string | null;
}

export interface ThreadMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  sent_at: string;
}

export class ModError extends Error {}
const clean = (m: string) => m.replace(/^.*?:\s*/, "");

const rpc = async (fn: string, args: Record<string, unknown>) => {
  if (!supabase) throw new ModError("No backend configured.");
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new ModError(clean(error.message));
};

export const resolveReport = (id: string, resolution: string) =>
  rpc("resolve_report", { p_report: id, p_resolution: resolution });

export const suspendPerson = (id: string, reason: string) =>
  rpc("suspend_person", { p_user: id, p_reason: reason });

export const unsuspendPerson = (id: string, note = "") =>
  rpc("unsuspend_person", { p_user: id, p_note: note });

export const hideEvent = (id: string, note: string) =>
  rpc("hide_event", { p_event: id, p_note: note });

/** Takes the photo off every surface without touching the account. Most
 *  photo reports do not deserve a suspension. */
export const removePersonPhoto = (id: string, note: string) =>
  rpc("remove_photo", { p_user: id, p_note: note });

/** Only the messages of a thread someone has reported. Any other conversation
 *  comes back empty, and that is the database's doing, not this function's. */
export async function loadReportedThread(reportId: string): Promise<ThreadMessage[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("reported_thread", { p_report: reportId });
  if (error) throw new ModError(clean(error.message));
  return (data ?? []) as ThreadMessage[];
}

export function useIsModerator(): boolean | null {
  const uid = useUserId();
  const [yes, setYes] = useState<boolean | null>(hasBackend ? null : false);

  useEffect(() => {
    if (!hasBackend || !supabase || !uid) { setYes(false); return; }
    let alive = true;
    supabase.rpc("is_moderator", {}).then(({ data, error }) => {
      if (alive) setYes(!error && data === true);
    });
    return () => { alive = false; };
  }, [uid]);

  return yes;
}

export function useModeration() {
  const [people, setPeople] = useState<ModPerson[]>([]);
  const [reports, setReports] = useState<ModReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let alive = true;
    setLoading(true);
    Promise.all([
      supabase.from("moderation_people").select("*"),
      supabase.from("moderation_queue").select("*"),
    ]).then(([p, r]) => {
      if (!alive) return;
      setPeople((p.data ?? []) as ModPerson[]);
      setReports((r.data ?? []) as ModReport[]);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [tick]);

  return { people, reports, loading, refresh };
}

export interface Standing { suspended: boolean; reason: string | null; since: string | null }

/** What the suspended person is told. Everyone else gets `suspended: false`. */
export function useMyStanding(): Standing | null {
  const uid = useUserId();
  const [s, setS] = useState<Standing | null>(null);

  useEffect(() => {
    if (!hasBackend || !supabase || !uid) { setS({ suspended: false, reason: null, since: null }); return; }
    let alive = true;
    supabase.rpc("my_standing", {}).then(({ data, error }) => {
      if (!alive) return;
      const row = Array.isArray(data) ? data[0] : data;
      // A failed read is not proof of anything, and locking someone out
      // because a query timed out would be the wrong way to be wrong.
      setS(error || !row ? { suspended: false, reason: null, since: null } : row as Standing);
    });
    return () => { alive = false; };
  }, [uid]);

  return s;
}
