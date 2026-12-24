import { useCallback, useEffect, useState } from "react";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";

/**
 * The age gate, client side.
 *
 * Nothing here is the gate. The gate is in Postgres: handle_new_user refuses an
 * under-18 signup, a trigger on kapits, rsvps, events and messages refuses
 * anyone who has not answered, and public_profiles leaves them off the map.
 * This file exists so that a person meets a plain question instead of a
 * database error.
 */

export const MIN_AGE = 18;

/**
 * Whole years, counted properly. Subtracting birth years reads a year high for
 * most of the year, which on an age gate means letting in people who are not
 * old enough yet.
 */
export function isAdult(iso: string, today = new Date()): boolean {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return false;
  const [y, m, d] = parts;
  const eighteenth = [y + MIN_AGE, m, d];
  const now = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  for (let i = 0; i < 3; i++) {
    if (now[i] !== eighteenth[i]) return now[i] > eighteenth[i];
  }
  return true; // their birthday is today
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * The input is bounded at today and 1900, and nowhere near eighteen. Putting
 * the threshold in the field, or in the label above it, tells a fifteen year
 * old exactly which year to type. The question stays plain and the refusal
 * comes afterwards.
 */
export const EARLIEST_BIRTH_DATE = "1900-01-01";
export const todayISO = (today = new Date()) => iso(today);

export class AgeError extends Error {}
const clean = (m: string) => m.replace(/^.*?:\s*/, "");

/** Answer the question. Refused answers are not stored, and an answer that
 *  lands cannot be changed from here. */
export async function setBirthDate(date: string): Promise<void> {
  if (!supabase) throw new AgeError("No backend configured.");
  const { error } = await supabase.rpc("set_birth_date", { p_birth: date });
  if (error) throw new AgeError(clean(error.message));
}

export type GateStatus = "loading" | "open" | "needed";

/**
 * "needed" means signed in with no date on file: an OAuth account, or one that
 * predates the gate. Signed out is "open", because looking around has never
 * needed an account.
 */
export function useAgeGate(): { status: GateStatus; refresh: () => void } {
  const uid = useUserId();
  const [status, setStatus] = useState<GateStatus>(hasBackend ? "loading" : "open");
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!hasBackend || !supabase) { setStatus("open"); return; }
    if (!uid) { setStatus("open"); return; }

    let alive = true;
    setStatus("loading");
    supabase.from("profiles").select("birth_date").eq("id", uid).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        // A read that fails is not proof of anything, so it does not lock
        // anyone out. The database refuses the writes either way.
        if (error) { setStatus("open"); return; }
        setStatus(data?.birth_date ? "open" : "needed");
      });

    return () => { alive = false; };
  }, [uid, tick]);

  return { status, refresh };
}
