import { useCallback, useEffect, useState } from "react";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";

/**
 * Seats at someone else's table, and the host's side of the same thing.
 *
 * Whether a seat is confirmed on the spot or waits for the host is the event's
 * own `open_to_everyone`, decided when it was posted. The client does not get a
 * say and does not need to know: take_seat returns whichever status applies.
 */

export type SeatStatus = "pending" | "confirmed" | "declined" | "sabit";

export class SeatError extends Error {}

const clean = (m: string) => m.replace(/^.*?:\s*/, "");

/** Every seat you hold or have asked for, by event id. */
export function useMySeats() {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const [seats, setSeats] = useState<Record<string, SeatStatus>>({});
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase) { setSeats({}); return; }
    let alive = true;
    supabase.from("my_seats").select("event_id, status").then(({ data }) => {
      if (!alive || !data) return;
      const next: Record<string, SeatStatus> = {};
      for (const r of data as { event_id: string; status: SeatStatus }[]) next[r.event_id] = r.status;
      setSeats(next);
    });
    return () => { alive = false; };
  }, [live, uid, tick]);

  return { seats, refresh, live };
}

export async function takeSeat(eventId: string): Promise<SeatStatus> {
  if (!supabase) throw new SeatError("No backend configured.");
  const { data, error } = await supabase.rpc("take_seat", { p_event: eventId });
  if (error) throw new SeatError(clean(error.message));
  return data as SeatStatus;
}

export interface SeatRequest {
  id: string;
  event_id: string;
  status: SeatStatus;
  created_at: string;
  user_id: string;
  display_name: string | null;
  photo_url: string | null;
  region_ph: string | null;
}

/** Who is waiting on you, across every event you host. */
export function useSeatRequests() {
  const uid = useUserId();
  const live = hasBackend && !!uid;
  const [requests, setRequests] = useState<SeatRequest[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!live || !supabase) { setRequests([]); return; }
    let alive = true;
    supabase.from("event_requests").select("*").then(({ data }) => {
      if (alive && data) setRequests(data as SeatRequest[]);
    });
    return () => { alive = false; };
  }, [live, uid, tick]);

  return { requests, refresh, live };
}

export async function decideSeat(rsvpId: string, accept: boolean): Promise<SeatStatus> {
  if (!supabase) throw new SeatError("No backend configured.");
  const { data, error } = await supabase.rpc("decide_seat", { p_rsvp: rsvpId, p_accept: accept });
  if (error) throw new SeatError(clean(error.message));
  return data as SeatStatus;
}
