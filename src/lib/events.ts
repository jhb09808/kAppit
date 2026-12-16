import type { EventCategory } from "./types";
import { supabase } from "./supabase";

/**
 * Hosting an event.
 *
 * The browser sends plain fields and never a coordinate: create_event reads the
 * host's own position and the trigger jitters it, exactly as it does for a
 * profile pin. So the form has no location input and nothing to get wrong.
 */

export interface EventDraft {
  category: EventCategory;
  title: string;
  startsAt: string;          // ISO
  description?: string | null;
  venue?: string | null;
  seatsTotal?: number | null;
  openToEveryone?: boolean;
}

/** Thrown with the database's own message, which is written to be read by a person. */
export class HostError extends Error {}

export async function createEvent(d: EventDraft): Promise<string> {
  if (!supabase) throw new HostError("No backend configured.");

  const { data, error } = await supabase.rpc("create_event", {
    p_category: d.category,
    p_title: d.title,
    p_starts_at: d.startsAt,
    p_description: d.description ?? null,
    p_venue: d.venue ?? null,
    p_seats_total: d.seatsTotal ?? null,
    p_open_to_everyone: d.openToEveryone ?? true,
  });

  if (error) {
    // Postgres raise exception arrives as a message meant for the host, not a
    // stack trace. Pass it through rather than replacing it with "Try again".
    throw new HostError(error.message.replace(/^.*?:\s*/, ""));
  }
  return data as string;
}
