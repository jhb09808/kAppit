import { useEffect, useState } from "react";
import { hasBackend, supabase } from "./supabase";
import { gallery as seedGallery, note as demoNote } from "./seed";
import { useSocial } from "./social";

/**
 * Whether this viewer has the whole of someone's gallery.
 *
 * Everything a person writes about themselves is public, so there is nothing
 * else to ask for. What a kapit changes is the last three photos, and this is
 * the database's answer about that, not the client's guess: profile_cards
 * works it out from the kapits table.
 */
export interface CardState {
  unlocked: boolean;
  /** Their note, if they have one that has not expired. The server filters
   *  expired ones out, so anything here is live. */
  note: string | null;
  /** Their whole gallery, counted by the view rather than by what arrived.
   *  Lets the card say how many photos are behind the kapit instead of
   *  assuming a full five. */
  photoCount: number;
  /** How many people they are kapits with. Public: it is the one number that
   *  tells a stranger whether this person is part of anything here. */
  kapitCount: number;
  /** When you and they became kapits, or null when you are not. The card
   *  keys off this rather than off a status: a date means kapits. */
  kapitsSince: string | null;
}

export function useCard(userId: string | null): CardState {
  const social = useSocial();
  const demoMutual = userId ? social.kapits[userId] === "mutual" : false;
  const empty: CardState = { unlocked: false, photoCount: 0, note: null, kapitCount: 0, kapitsSince: null };
  const [state, setState] = useState<CardState>(empty);

  useEffect(() => {
    if (!userId) { setState(empty); return; }

    // No backend: the device-local kapit is the gate, and the demo gallery is
    // the count.
    if (!hasBackend || !supabase) {
      // The device store keeps no date and counts nobody but you, so the
      // count and the date stay empty here rather than being invented. Both
      // appear as soon as a database is configured.
      setState({
        unlocked: demoMutual,
        photoCount: seedGallery(userId).length,
        note: demoNote(userId),
        kapitCount: 0,
        kapitsSince: null,
      });
      return;
    }

    let alive = true;
    supabase
      .from("profile_cards")
      .select("unlocked, photo_count, note, kapit_count, kapits_since")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setState({
          unlocked: !!data?.unlocked,
          photoCount: (data?.photo_count as number | undefined) ?? 0,
          note: (data?.note as string | null) ?? null,
          kapitCount: (data?.kapit_count as number | undefined) ?? 0,
          kapitsSince: (data?.kapits_since as string | null) ?? null,
        });
      });

    return () => { alive = false; };
  }, [userId, demoMutual]);

  return state;
}
