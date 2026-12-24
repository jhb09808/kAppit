import { useCallback, useEffect, useState } from "react";
import type { Business, Event, MapItem, Profile } from "./types";
import { seedItems } from "./seed";
import { hasBackend, supabase } from "./supabase";

/**
 * Where the map's contents come from.
 *
 * With Supabase configured this reads the three public_* views, which is the
 * only way the client is allowed to see any of it: the exact columns are not in
 * those views at all, so there is nothing to leak. Without Supabase it falls
 * back to the bundled seed, which keeps the demo build clickable and lets the
 * UI be worked on offline.
 *
 * The views already do the jittering, the visibility check and the block filter
 * server-side, so nothing here re-applies them. A second jitter on an already
 * jittered point would be a bug, not extra safety.
 */

type FeedState =
  | { status: "loading"; items: MapItem[] }
  | { status: "ready"; items: MapItem[]; live: boolean }
  | { status: "error"; items: MapItem[]; message: string };

/** refresh() refetches in place, for when this session has just changed the data. */
export type Feed = FeedState & { refresh: () => void };

interface ProfileRow {
  id: string; display_name: string; photo_url: string | null; region_ph: string | null;
  city_ph: string | null;
  bio: string | null; primary_type: Profile["primary_type"];
  open_to_friends: boolean; open_to_dating: boolean;
  is_new_arrival: boolean; is_verified: boolean;
  approx_lng: number | null; approx_lat: number | null;
}

interface EventRow {
  id: string; host_id: string; category: Event["category"]; title: string;
  description: string | null; starts_at: string; venue: string | null;
  open_to_everyone: boolean; seats_total: number | null; seats_taken: number;
  sabit_open: boolean; is_live: boolean; approx_lng: number; approx_lat: number;
}

interface BusinessRow {
  id: string; name: string; category: Business["category"]; description: string | null;
  address: string | null; hours: string | null; is_filipino_owned: boolean;
  lng: number; lat: number;
}

const toProfile = (r: ProfileRow): Profile => ({
  ...r,
  // The dating layer is served by a separate view to a viewer who opted in, so
  // these are absent here by design rather than missing by accident.
  gender: null,
  birth_year: null,
  is_visible: true,
  approx_lng: r.approx_lng,
  approx_lat: r.approx_lat,
});

export function useFeed(): Feed {
  const [feed, setFeed] = useState<FeedState>(() =>
    hasBackend ? { status: "loading", items: [] } : { status: "ready", items: seedItems(), live: false });
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!hasBackend || !supabase) return;
    let alive = true;

    (async () => {
      const [people, events, businesses] = await Promise.all([
        supabase.from("public_profiles").select("*"),
        supabase.from("public_events").select("*"),
        supabase.from("public_businesses").select("*"),
      ]);
      if (!alive) return;

      const failed = [people.error, events.error, businesses.error].find(Boolean);
      if (failed) {
        setFeed({ status: "error", items: [], message: failed.message });
        return;
      }

      const byId = new Map<string, Profile>();
      for (const r of (people.data ?? []) as ProfileRow[]) byId.set(r.id, toProfile(r));

      const items: MapItem[] = [];
      for (const p of byId.values()) {
        if (p.approx_lng == null || p.approx_lat == null) continue;   // visible but never placed
        items.push({ kind: "person", id: p.id, lng: p.approx_lng, lat: p.approx_lat, data: p });
      }
      for (const r of (events.data ?? []) as EventRow[]) {
        items.push({
          kind: "event", id: r.id, lng: r.approx_lng, lat: r.approx_lat,
          data: { ...r, host: byId.get(r.host_id) },
        });
      }
      for (const r of (businesses.data ?? []) as BusinessRow[]) {
        items.push({ kind: "business", id: r.id, lng: r.lng, lat: r.lat, data: r });
      }

      setFeed({ status: "ready", items, live: true });
    })().catch((e: unknown) => {
      if (alive) setFeed({ status: "error", items: [], message: e instanceof Error ? e.message : "Could not reach the server." });
    });

    return () => { alive = false; };
  }, [tick]);

  return { ...feed, refresh };
}
