import { useEffect, useState } from "react";
import { hasBackend, supabase } from "./supabase";

/**
 * The note: one line about right now, over your avatar, gone in twelve hours.
 *
 * The expiry is a deadline, not a countdown. The server stores "expires at
 * 07:21" and every reader asks the same question of it, so nothing has to run
 * on a schedule and a reload cannot drift. This file never computes an expiry
 * of its own; it only reads the one it was given.
 */

export const NOTE_MAX = 80;
export const NOTE_HOURS = 12;

export class NoteError extends Error {}

export interface Note {
  text: string;
  until: Date;
}

/** "Clears in 11h 20m", or "Clears in 14m" in the last hour. */
export function clearsIn(until: Date): string {
  const ms = Math.max(0, until.getTime() - Date.now());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `Clears in ${h}h ${m}m` : `Clears in ${m}m`;
}

/**
 * Your own note, with the controls to change it.
 *
 * The server is the one that decides when a note dies, so saving returns the
 * new deadline rather than the client guessing at it.
 */
export function useMyNote(userId: string | null) {
  const [note, setNote] = useState<Note | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId || !hasBackend || !supabase) { setNote(null); return; }
    let alive = true;
    setLoading(true);
    supabase
      .from("profile_cards")
      .select("note, note_until")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setNote(data?.note && data.note_until
          ? { text: data.note as string, until: new Date(data.note_until as string) }
          : null);
        setLoading(false);
      });
    return () => { alive = false; };
  }, [userId]);

  /** Empty text deletes it. Saving always restarts the twelve hours, because
   *  an edit is a new note rather than an extension of a stale one. */
  const save = async (text: string): Promise<void> => {
    if (!supabase) throw new NoteError("No backend configured.");
    const t = text.trim();
    const { data, error } = await supabase.rpc("set_note", { p_text: t || null });
    if (error) throw new NoteError(error.message);
    setNote(t && data ? { text: t, until: new Date(data as string) } : null);
  };

  return { note, loading, save };
}
