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
}

export function useCard(userId: string | null): CardState {
  const social = useSocial();
  const demoMutual = userId ? social.kapits[userId] === "mutual" : false;
  const [state, setState] = useState<CardState>({ unlocked: false, photoCount: 0, note: null });

  useEffect(() => {
    if (!userId) { setState({ unlocked: false, photoCount: 0, note: null }); return; }

    // No backend: the device-local kapit is the gate, and the demo gallery is
    // the count.
    if (!hasBackend || !supabase) {
      setState({
        unlocked: demoMutual,
        photoCount: seedGallery(userId).length,
        note: demoNote(userId),
      });
      return;
    }

    let alive = true;
    supabase
      .from("profile_cards")
      .select("unlocked, photo_count, note")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setState({
          unlocked: !!data?.unlocked,
          photoCount: (data?.photo_count as number | undefined) ?? 0,
          note: (data?.note as string | null) ?? null,
        });
      });

    return () => { alive = false; };
  }, [userId, demoMutual]);

  return state;
}
