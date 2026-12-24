import { useEffect, useState } from "react";
import { hasBackend, supabase } from "./supabase";
import { people as seedPeople } from "./seed";
import { useSocial } from "./social";

/**
 * A profile card: everything a person shows, and whether this viewer has
 * earned the rest of it.
 *
 * `unlocked` is the database's answer, not the client's guess. profile_cards
 * returns city_ph as null to anyone who is not a kapit, so a bug in the
 * interface shows nothing rather than showing too much. The flag comes back
 * from the same row for the sake of the wording: "unlocks when you kapit" and
 * "they have not filled this in" look identical from a null alone.
 */

export interface ProfileCard {
  id: string;
  /** Null unless unlocked, or unless they never filled it in. */
  cityPh: string | null;
  unlocked: boolean;
}

export function useProfileCard(userId: string | null) {
  const social = useSocial();
  const [card, setCard] = useState<ProfileCard | null>(null);

  // Read before the effect, so the demo path does not depend on hook order.
  const demoMutual = userId ? social.kapits[userId] === "mutual" : false;

  useEffect(() => {
    if (!userId) {
      setCard(null);
      return;
    }

    // No backend: the seed is the data and the device-local kapit is the gate.
    if (!hasBackend || !supabase) {
      const p = seedPeople.find((x) => x.id === userId);
      setCard({
        id: userId,
        cityPh: demoMutual ? (p?.city_ph ?? null) : null,
        unlocked: demoMutual,
      });
      return;
    }

    let alive = true;
    supabase
      .from("profile_cards")
      .select("id, city_ph, unlocked")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setCard(
          data
            ? {
                id: data.id as string,
                cityPh: (data.city_ph as string | null) ?? null,
                unlocked: !!data.unlocked,
              }
            : null,
        );
      });

    return () => {
      alive = false;
    };
  }, [userId, demoMutual]);

  return card;
}
