import { useEffect, useState } from "react";
import { hasBackend, supabase } from "./supabase";
import { gallery as seedGallery } from "./seed";

/**
 * The photo gallery: up to five, and only a kapit sees them.
 *
 * Unlike the avatar, these do not live in a public bucket. A public bucket
 * serves anyone holding the URL, so one leaked link would make the kapit gate
 * decoration. The gallery bucket is private, and a viewer gets a signed URL
 * for a path only after the database has already agreed they may read the row
 * that path came from.
 *
 * Which means the gate is enforced twice over and neither one is in this
 * file: profile_photos' policy decides who gets a path, and the storage
 * policy decides who gets bytes. If both are wrong this is not the fix.
 */

const BUCKET = "gallery";

/** How long a signed URL lasts. Long enough to look at a profile, short
 *  enough that a copied link is not a permanent back door. */
const SIGNED_FOR = 60 * 60;

export const MAX_PHOTOS = 5;

/** How many of a gallery anyone can see. The rest open on a kapit. Matches
 *  gallery_public_count() in the database, which is the one that counts: this
 *  copy only decides what the interface labels and explains. */
export const PUBLIC_PHOTOS = 2;

export class GalleryError extends Error {}

export interface GalleryPhoto {
  id: string;
  path: string;
  /** Signed, so it expires. Null while it is still being fetched, or if
   *  signing failed, in which case the tile shows as unavailable rather than
   *  as a broken image. */
  url: string | null;
}

/** Signed URLs for a batch of paths, in the same order. */
async function sign(paths: string[]): Promise<(string | null)[]> {
  if (!supabase || paths.length === 0) return paths.map(() => null);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, SIGNED_FOR);
  if (error || !data) return paths.map(() => null);
  // createSignedUrls answers in the order asked, but it reports per-item
  // errors rather than failing the batch, so read each one.
  return data.map((d) => (d.error ? null : (d.signedUrl ?? null)));
}

/**
 * Someone's gallery, as this viewer is allowed to see it.
 *
 * An empty array means either "no photos" or "not your kapit". The caller
 * cannot tell those apart from here, and should not: the card already knows
 * whether it is unlocked, and says so in words rather than showing an empty
 * grid and letting the viewer guess.
 */
export function useGallery(userId: string | null, demoUnlocked = true) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) {
      setPhotos([]);
      return;
    }

    // No backend: the demo's own photos, already inline, nothing to sign. The
    // split is applied here because there is no database to apply it.
    if (!hasBackend || !supabase) {
      const all = seedGallery(userId).map((url, i) => ({ id: `${userId}-${i}`, path: "", url }));
      setPhotos(demoUnlocked ? all : all.slice(0, PUBLIC_PHOTOS));
      return;
    }
    let alive = true;
    setLoading(true);

    void (async () => {
      const { data, error } = await supabase!
        .from("profile_photos")
        .select("id, path")
        .eq("user_id", userId)
        .order("sort")
        .order("created_at");

      if (!alive) return;
      if (error || !data) {
        setPhotos([]);
        setLoading(false);
        return;
      }

      const urls = await sign(data.map((r) => r.path as string));
      if (!alive) return;
      setPhotos(
        data.map((r, i) => ({ id: r.id as string, path: r.path as string, url: urls[i] })),
      );
      setLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [userId, demoUnlocked]);

  return { photos, loading, setPhotos };
}

/**
 * Add one. The file goes up first, then the row, so a failure leaves an
 * orphaned object rather than a row pointing at nothing.
 *
 * The five-photo cap is checked by a trigger, not here: a count in the client
 * is a race with the person's second tab. This reports the refusal in the
 * words the person needs.
 */
export async function addPhoto(userId: string, blob: Blob): Promise<GalleryPhoto> {
  if (!supabase) throw new GalleryError("No backend configured.");

  const path = `${userId}/${crypto.randomUUID()}.jpg`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (upErr) throw new GalleryError(upErr.message);

  const { data, error } = await supabase
    .from("profile_photos")
    .insert({ user_id: userId, path })
    .select("id, path")
    .single();

  if (error || !data) {
    // The row is what makes the file readable and findable, so without it the
    // file is rubbish. Clear it up rather than leaving it to count against the
    // person's own storage.
    await supabase.storage.from(BUCKET).remove([path]);
    throw new GalleryError(
      /five/i.test(error?.message ?? "")
        ? `That is five photos, which is the most a profile holds. Remove one first.`
        : (error?.message ?? "The photo could not be saved."),
    );
  }

  const [url] = await sign([data.path as string]);
  return { id: data.id as string, path: data.path as string, url };
}

/** Remove one of your own: the row first, then the file. The row is what
 *  grants access, so dropping it first closes the door immediately even if
 *  deleting the object fails. */
export async function removePhoto(photo: GalleryPhoto): Promise<void> {
  if (!supabase) throw new GalleryError("No backend configured.");

  const { error } = await supabase.from("profile_photos").delete().eq("id", photo.id);
  if (error) throw new GalleryError(error.message);

  await supabase.storage.from(BUCKET).remove([photo.path]);
}

/**
 * Save a new order. The whole list goes in one call, because a half-applied
 * reorder would briefly leave a photo public that the person had just dragged
 * out of the public two.
 */
export async function reorder(ids: string[]): Promise<void> {
  if (!supabase) return;              // demo: the order is local and already set
  const { error } = await supabase.rpc("reorder_gallery", { p_ids: ids });
  if (error) throw new GalleryError(error.message);
}
