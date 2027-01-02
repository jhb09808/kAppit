import { addPhoto } from "./gallery";
import { supabase } from "./supabase";
import type { Answers } from "../screens/onboardingBeats";

/**
 * Writing down what Kap was told.
 *
 * Saved a beat at a time rather than all at the end. Somebody who answers
 * five questions and closes the tab should keep those five: the account
 * already exists by the time any of this runs, so there is a row to write
 * into from the first answer onward, and nothing is gained by holding them
 * in memory until the last screen.
 *
 * Every write is partial on purpose. An answer Kap has not asked for yet, or
 * one that was skipped, is absent from the patch rather than present and
 * empty, so a later pass cannot blank a field the person filled in earlier
 * through Settings.
 */

/** Columns a given beat is responsible for, keyed by the beat's own id. */
type Patch = Record<string, unknown>;

export function patchFor(id: string, a: Answers): Patch | null {
  switch (id) {
    case "name":
      return a.name.trim() ? { display_name: a.name.trim() } : null;

    case "birthday":
      return a.birthday ? { birth_date: a.birthday } : null;

    case "bornph":
      /* The answer itself matters even before the place: it decides which of
         the two origin shapes the profile card should read. */
      return a.bornPh === null ? null : { born_ph: a.bornPh };

    case "homeph":
      return a.province || a.town
        ? { region_ph: a.province || null, city_ph: a.town || null }
        : null;

    case "homeworld":
      return a.from.trim() ? { home_place: a.from.trim() } : null;

    case "badges":
      /* The trigger keeps primary_type and the two booleans in step, so this
         writes the array alone and lets the database do the rest. */
      return a.badges.length ? { types: a.badges } : null;

    case "bio":
      return a.bio.trim() ? { bio: a.bio.trim() } : null;

    case "location":
      return a.location === null ? null : { is_visible: a.location };

    default:
      return null;
  }
}

/** One beat's answer, written as soon as it is given. */
export async function saveBeat(userId: string, id: string, a: Answers): Promise<void> {
  const patch = patchFor(id, a);
  if (!patch || !supabase) return;
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) throw error;
}

/**
 * The photos, at the end, because they are the slow part.
 *
 * Uploaded in order so that sort follows the order the person put them in,
 * which is what decides the two that are public. One failure does not lose
 * the rest: each is attempted and the count that landed comes back, so the
 * caller can say what happened instead of pretending it all worked.
 */
export async function savePhotos(userId: string, files: File[]): Promise<number> {
  let saved = 0;
  for (const file of files) {
    if (!file) continue;
    try {
      await addPhoto(userId, file);
      saved++;
    } catch {
      /* Keep going: a profile with three of five photos is worth more than
         one with none because the fourth was too large. */
    }
  }
  return saved;
}
