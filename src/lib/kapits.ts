import { useCallback, useEffect, useState } from "react";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";

/**
 * Kapits, as a thing the other person agrees to.
 *
 * Until now a kapit was one-sided and lived in localStorage: you tapped, and the
 * app remembered on your device that you liked someone. There was no request to
 * answer and nothing for them to see. The table and the two functions behind
 * this are in 20261217220000_kapits.sql.
 *
 * A decline never comes back here as "declined". The server reports it to the
 * sender as still pending, so this file never has to decide whether to be
 * honest; it simply does not know.
 */

export type KapitStatus = "pending" | "accepted";
export type KapitDirection = "in" | "out";

export interface KapitTie {
  direction: KapitDirection;
  status: KapitStatus;
}

export class KapitError extends Error {}

const clean = (m: string) => m.replace(/^.*?:\s*/, "");

/** Everyone you have a kapit with or have asked, by person id. */
export function useKapits() {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const [ties, setTies] = useState<Record<string, KapitTie>>({});
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase) { setTies({}); return; }
    let alive = true;
    supabase.from("my_kapits").select("person_id, direction, status").then(({ data }) => {
      if (!alive || !data) return;
      const next: Record<string, KapitTie> = {};
      for (const r of data as { person_id: string; direction: KapitDirection; status: KapitStatus }[]) {
        // An accepted tie shows up on both sides of the union; either row says the
        // same thing, so last one wins and the order does not matter.
        next[r.person_id] = { direction: r.direction, status: r.status };
      }
      setTies(next);
    });
    return () => { alive = false; };
  }, [live, uid, tick]);

  return { ties, refresh, live };
}

export async function sendKapit(personId: string): Promise<KapitStatus> {
  if (!supabase) throw new KapitError("No backend configured.");
  const { data, error } = await supabase.rpc("send_kapit", { p_person: personId });
  if (error) throw new KapitError(clean(error.message));
  return data as KapitStatus;
}

export async function decideKapit(personId: string, accept: boolean): Promise<string> {
  if (!supabase) throw new KapitError("No backend configured.");
  const { data, error } = await supabase.rpc("decide_kapit", { p_person: personId, p_accept: accept });
  if (error) throw new KapitError(clean(error.message));
  return data as string;
}

export interface KapitRequest {
  person_id: string;
  created_at: string;
  display_name: string | null;
  photo_url: string | null;
  region_ph: string | null;
}

/** Who has asked to kapit you and is waiting for an answer. */
export function useKapitRequests() {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const [requests, setRequests] = useState<KapitRequest[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase) { setRequests([]); return; }
    let alive = true;
    supabase.from("kapit_requests").select("*").then(({ data }) => {
      if (alive && data) setRequests(data as KapitRequest[]);
    });
    return () => { alive = false; };
  }, [live, uid, tick]);

  return { requests, refresh, live };
}
