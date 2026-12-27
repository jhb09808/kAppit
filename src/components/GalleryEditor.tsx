import { useRef, useState } from "react";
import PhotoCrop, { loadImage } from "./PhotoCrop";
import {
  MAX_PHOTOS, PUBLIC_PHOTOS, addPhoto, removePhoto, reorder,
} from "../lib/gallery";
import type { GalleryPhoto } from "../lib/gallery";
import { useUserId } from "../lib/auth";
import "./GalleryEditor.css";

/**
 * Your own gallery, on the You screen.
 *
 * Five photos. The first two are public; the rest open to your kapits. Which
 * two are public is decided by where you drag them, so the choice is yours
 * rather than a rule to work around, and every tile says out loud who sees
 * it, which survives the grid wrapping in a way a dividing line does not.
 *
 * Reordering is pointer-based rather than HTML5 drag-and-drop, because the
 * native API does not fire on touch and this is mostly a phone screen. Each
 * tile also carries a pair of arrow buttons: dragging is the quick way, and
 * the arrows are how it works with a keyboard, and how it works when a drag
 * across a wrapped row would be awkward.
 */
/* The photos come from the caller rather than from a second useGallery.
   Two copies of the hook meant two copies of the list, so reordering here
   left the cover above showing the old order until a reload. */
export default function GalleryEditor({ photos, setPhotos, loading }: {
  photos: GalleryPhoto[];
  setPhotos: React.Dispatch<React.SetStateAction<GalleryPhoto[]>>;
  loading: boolean;
}) {
  const uid = useUserId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try { await fn(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
    finally { setBusy(false); }
  };

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so picking the same file twice still fires
    if (!file || !uid) return;
    setErr(null);
    loadImage(file).then(setPending).catch((x: Error) => setErr(x.message));
  };

  const close = () => { pending?.close(); setPending(null); };

  /** Move a photo to a new index and save the order. The screen moves first,
   *  so a drag feels immediate; if the save fails the message says so and the
   *  next load shows the truth. */
  const moveTo = (id: string, to: number) => {
    const from = photos.findIndex((p) => p.id === id);
    if (from === -1 || to < 0 || to >= photos.length || to === from) return;
    const next = [...photos];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setPhotos(next);
    void run(() => reorder(next.map((p) => p.id)));
  };

  if (!uid) return <p className="t-caption gened">Sign in to add photos.</p>;

  const full = photos.length >= MAX_PHOTOS;

  return (
    <>
      <div className="gegrid">
        {photos.map((p, i) => (
          <div
            key={p.id}
            className={
              "gecell"
              + (dragging === p.id ? " gedrag" : "")
            }
            // The whole tile is the handle. A separate grip was a fifth
            // control on a 92px square, and the buttons below already stop
            // this from firing when one of them is what got pressed.
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              setDragging(p.id);
            }}
            // Dropping onto a tile puts the dragged one in its place.
            onPointerUp={() => { if (dragging && dragging !== p.id) moveTo(dragging, i); setDragging(null); }}
          >
            {p.url
              ? <img src={p.url} alt="" loading="lazy" draggable={false} />
              : <span className="gegone">Not available</span>}

            <span className={i < PUBLIC_PHOTOS ? "getag gepub" : "getag"}>
              {i < PUBLIC_PHOTOS ? "Public" : "Kapits"}
            </span>

            <div className="gearrows">
              <button type="button" disabled={busy || i === 0}
                      aria-label="Move this photo earlier"
                      onClick={() => moveTo(p.id, i - 1)}>‹</button>
              <button type="button" disabled={busy || i === photos.length - 1}
                      aria-label="Move this photo later"
                      onClick={() => moveTo(p.id, i + 1)}>›</button>
            </div>

            <button
              type="button"
              className="gex"
              disabled={busy}
              aria-label="Remove this photo"
              onClick={() => void run(async () => {
                await removePhoto(p);
                setPhotos((xs) => xs.filter((x) => x.id !== p.id));
              })}
            >×</button>
          </div>
        ))}

        {!full && (
          <button type="button" className="geadd" disabled={busy}
                  onClick={() => input.current?.click()}>
            <span aria-hidden="true">+</span>
            <span className="t-caption">{busy ? "Adding…" : "Add"}</span>
          </button>
        )}
      </div>

      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp"
             onChange={pick} hidden />

      {err && <p className="sierror gened">{err}</p>}
      {!err && (
        <p className="t-caption gened">
          {loading ? "Loading your photos…"
            : photos.length === 0
              ? `Your first ${PUBLIC_PHOTOS} show to everyone. The rest only to your kapits.`
              : `The first ${PUBLIC_PHOTOS} show to everyone, the rest only to your kapits. Drag to change which.`}
        </p>
      )}

      {pending && (
        <PhotoCrop
          bitmap={pending}
          busy={busy}
          shape="square"
          onCancel={close}
          onConfirm={(blob) => {
            void run(async () => {
              const added = await addPhoto(uid, blob);
              setPhotos((xs) => [...xs, added]);
              close();
            });
          }}
        />
      )}
    </>
  );
}
