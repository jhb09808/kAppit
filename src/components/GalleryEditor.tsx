import { useRef, useState } from "react";
import PhotoCrop, { loadImage } from "./PhotoCrop";
import { MAX_PHOTOS, addPhoto, removePhoto, useGallery } from "../lib/gallery";
import { useUserId } from "../lib/auth";
import "./GalleryEditor.css";

/**
 * Your own gallery, on the You screen.
 *
 * Up to five photos, shown to your kapits and to nobody else. Goes through the
 * same crop sheet as the avatar, so what reaches the bucket is a 1024px square
 * JPEG rather than a four-megabyte original.
 *
 * The cap is enforced by a trigger in the database. This hides the add tile at
 * five as a courtesy, and still reports the refusal if the person has the page
 * open twice.
 */
export default function GalleryEditor() {
  const uid = useUserId();
  const { photos, setPhotos, loading } = useGallery(uid);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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

  if (!uid) return <p className="t-caption gened">Sign in to add photos.</p>;

  const full = photos.length >= MAX_PHOTOS;

  return (
    <>
      <div className="gegrid">
        {photos.map((p) => (
          <div key={p.id} className="gecell">
            {p.url
              ? <img src={p.url} alt="" loading="lazy" />
              : <span className="gegone">Not available</span>}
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
            : full ? `Five is the most a profile holds.`
            : `Only your kapits see these. ${MAX_PHOTOS - photos.length} left.`}
        </p>
      )}

      {pending && (
        <PhotoCrop
          bitmap={pending}
          busy={busy}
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
