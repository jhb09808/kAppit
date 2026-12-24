import { useCallback, useEffect, useRef, useState } from "react";
import type { PersonType } from "./types";
import { useUserId } from "./auth";
import { hasBackend, supabase } from "./supabase";
import { useSettings, type Settings } from "./settings";

/**
 * The signed-in person's own profile row.
 *
 * Two sources, one shape. Signed in with a backend, this is the `profiles` row
 * and the device settings are ignored for these fields; otherwise it is the
 * localStorage store, so the demo build keeps working offline.
 *
 * The map fields are deliberately split. `is_visible` and `privacy_band` the
 * person sets. `exact_location` they never type: it comes from the browser, and
 * the database jitters it into `approx_location` on write. The client never
 * sees or sends an approximate point, so there is no way for it to send a real
 * one by mistake.
 */

export interface ProfileFields {
  displayName: string;
  regionPh: string;
  cityPh: string;
  bio: string;
  primaryType: PersonType;
  visible: boolean;
  openToFriends: boolean;
  openToDating: boolean;
  privacyBand: number;
}

const FROM_SETTINGS = (s: Settings): ProfileFields => ({
  displayName: s.displayName, regionPh: s.regionPh, cityPh: s.cityPh ?? "", bio: s.bio, primaryType: s.primaryType,
  visible: s.visible, openToFriends: s.openToFriends, openToDating: s.openToDating, privacyBand: s.privacyBand,
});

/** ProfileFields names on the left, the column names the database uses on the right. */
const COLUMN: Record<keyof ProfileFields, string> = {
  displayName: "display_name", regionPh: "region_ph", cityPh: "city_ph", bio: "bio", primaryType: "primary_type",
  visible: "is_visible", openToFriends: "open_to_friends", openToDating: "open_to_dating",
  privacyBand: "privacy_band",
};

interface Row {
  display_name: string | null; region_ph: string | null; city_ph: string | null; bio: string | null;
  primary_type: PersonType; is_visible: boolean; open_to_friends: boolean;
  open_to_dating: boolean; privacy_band: number; exact_location: unknown;
  photo_url: string | null;
}

const fromRow = (r: Row): ProfileFields => ({
  displayName: r.display_name ?? "", regionPh: r.region_ph ?? "", cityPh: r.city_ph ?? "", bio: r.bio ?? "",
  primaryType: r.primary_type, visible: r.is_visible, openToFriends: r.open_to_friends,
  openToDating: r.open_to_dating, privacyBand: r.privacy_band ?? 0,
});

export type SaveState = "idle" | "saving" | "saved" | "error";

export function useProfile() {
  const uid = useUserId();
  const { settings, update } = useSettings();
  const live = hasBackend && !!uid;

  const [row, setRow] = useState<ProfileFields | null>(null);
  const [loading, setLoading] = useState(live);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [placed, setPlaced] = useState(false);
  // Not one of the ProfileFields: the photo is written by uploadPhoto, not by
  // save(), so it is held beside them rather than inside them.
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const pending = useRef<Partial<ProfileFields>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!live || !supabase || !uid) { setLoading(false); return; }
    let alive = true;
    setLoading(true);
    supabase.from("profiles")
      .select("display_name, region_ph, city_ph, bio, primary_type, is_visible, open_to_friends, open_to_dating, privacy_band, exact_location, photo_url")
      .eq("id", uid).single()
      .then(({ data, error }) => {
        if (!alive) return;
        if (!error && data) {
          setRow(fromRow(data as Row));
          setPlaced((data as Row).exact_location != null);
          setPhotoUrl((data as Row).photo_url ?? null);
        }
        setLoading(false);
      });
    return () => { alive = false; };
  }, [live, uid]);

  /**
   * Typing in a text field fires on every keystroke, so writes are collected and
   * sent once the person stops. The local copy updates immediately, otherwise
   * the field fights the user's cursor.
   */
  const flush = useCallback(async () => {
    if (!supabase || !uid) return;
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length === 0) return;

    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) payload[COLUMN[k as keyof ProfileFields]] = v;

    setSaveState("saving");
    const { error } = await supabase.from("profiles").update(payload).eq("id", uid);
    setSaveState(error ? "error" : "saved");
  }, [uid]);

  const save = useCallback((patch: Partial<ProfileFields>) => {
    if (!live) { update(patch); return; }
    setRow((cur) => (cur ? { ...cur, ...patch } : cur));
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 600);
  }, [live, update, flush]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return {
    profile: live ? row : FROM_SETTINGS(settings),
    photoUrl,
    setPhotoUrl,
    loading,
    live,
    saveState: live ? saveState : "idle" as SaveState,
    /** False when the person has never been placed: visible, but on no map. */
    placed: live ? placed : true,
    save,
  };
}

/* ---------- location ---------- */

let lastPush = { at: 0, lng: 0, lat: 0 };

/** Rough metres between two points. Good enough to decide whether to write. */
function metresBetween(aLng: number, aLat: number, bLng: number, bLat: number): number {
  const dx = (aLng - bLng) * 111_320 * Math.cos((aLat * Math.PI) / 180);
  const dy = (aLat - bLat) * 110_540;
  return Math.hypot(dx, dy);
}

/**
 * Send the person's real position. The database jitters it on write, so this is
 * the only place a true coordinate leaves the browser, and it only goes to the
 * row the person owns: the function reads auth.uid() itself, so there is no
 * user id to pass and none to get wrong.
 *
 * Throttled: a GPS fix arrives every few seconds and almost all of them say the
 * same thing. Writes happen when they have moved 100 m or five minutes have
 * passed, whichever comes first.
 */
export async function pushLocation(lng: number, lat: number): Promise<void> {
  if (!supabase) return;
  const now = Date.now();
  const moved = metresBetween(lng, lat, lastPush.lng, lastPush.lat);
  if (lastPush.at && moved < 100 && now - lastPush.at < 300_000) return;

  const { error } = await supabase.rpc("set_my_location", { lng, lat });
  if (!error) lastPush = { at: now, lng, lat };
}

/**
 * The two map fields, wherever they live.
 *
 * The eye on the map and the toggle in Settings touch the same two values the
 * Profile screen does, so they have to go through the same place. Signed in,
 * that is the database; otherwise the device. `askedVisibility` stays on the
 * device either way: whether the one-time prompt has been answered is a fact
 * about this browser, not about the person.
 */
export function useMapPrefs() {
  const { profile, photoUrl, live, save } = useProfile();
  const { settings, update } = useSettings();
  return {
    // The map's own button is the person's face now, so it needs the two
    // fields an Avatar takes. useProfile is already subscribed here; asking
    // for it again in MapScreen would be a second copy of the same row.
    name: profile?.displayName ?? "",
    photoUrl,
    visible: live ? (profile?.visible ?? false) : settings.visible,
    privacyBand: live ? (profile?.privacyBand ?? 0) : settings.privacyBand,
    setVisible: (v: boolean) => { save({ visible: v }); update({ askedVisibility: true }); },
    setPrivacyBand: (b: number) => save({ privacyBand: b }),
  };
}
