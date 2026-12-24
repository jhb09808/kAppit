import { supabase } from "./supabase";

/**
 * Profile photos.
 *
 * What arrives here is already a 1024px square JPEG: PhotoCrop produced it
 * from the part of the image the person chose. A photo off a phone is four or
 * five megabytes and three thousand pixels wide, for a circle that renders at
 * forty-four, so uploading the original would cost the person their data
 * allowance, cost the bucket its quota, and cost every viewer of the map a
 * slow pin.
 *
 * The bucket caps uploads at two megabytes, comfortably above what the crop
 * produces and well under an unresized original, so anything that reaches the
 * cap did not come through our code.
 */

const BUCKET = "avatars";

export class PhotoError extends Error {}

/** The object path out of a public URL, or null if it is not one of ours. */
function pathOf(url: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const at = url.indexOf(marker);
  return at === -1 ? null : url.slice(at + marker.length);
}

/**
 * Resize, upload, point the profile at it, then remove the one it replaced.
 *
 * In that order on purpose. The new file exists before the column moves, and
 * the column moves before the old file goes, so a failure anywhere leaves a
 * profile pointing at a photo that is really there. The cost of that ordering
 * is an orphaned file when the last step fails, which is rubbish rather than
 * breakage.
 */
export async function uploadPhoto(userId: string, blob: Blob): Promise<string> {
  if (!supabase) throw new PhotoError("No backend configured.");

  const name = `${crypto.randomUUID()}.jpg`;
  const path = `${userId}/${name}`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (upErr) throw new PhotoError(upErr.message);

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
  const url = pub.publicUrl;

  const { data: old } = await supabase
    .from("profiles").select("photo_url").eq("id", userId).maybeSingle();

  const { error: setErr } = await supabase
    .from("profiles").update({ photo_url: url }).eq("id", userId);
  if (setErr) {
    // Put the new file back rather than leave it for nothing.
    await supabase.storage.from(BUCKET).remove([path]);
    throw new PhotoError(setErr.message);
  }

  const previous = pathOf(old?.photo_url ?? null);
  if (previous && previous !== path) {
    await supabase.storage.from(BUCKET).remove([previous]);
  }

  return url;
}

/** Take your own photo off. The file goes too, which is the whole point. */
export async function removePhoto(userId: string): Promise<void> {
  if (!supabase) throw new PhotoError("No backend configured.");

  const { data: row } = await supabase
    .from("profiles").select("photo_url").eq("id", userId).maybeSingle();

  const { error } = await supabase
    .from("profiles").update({ photo_url: null }).eq("id", userId);
  if (error) throw new PhotoError(error.message);

  const path = pathOf(row?.photo_url ?? null);
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}
