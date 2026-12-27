import { Icon } from "./Icon";
import { MAX_PHOTOS, PUBLIC_PHOTOS } from "../lib/gallery";
import type { GalleryPhoto } from "../lib/gallery";
import "./GalleryCover.css";

/**
 * Your photos as a cover across the top of You.
 *
 * They were a grid of square tiles in a section partway down the screen,
 * which is how an editor looks, not how a profile looks. On your own screen
 * the photos are the thing you are most likely to change and the first thing
 * anyone else sees of you, so they go at the top, full width, before your
 * name.
 *
 * Three show at most: one large, two stacked beside it, and a count over the
 * last one for the rest. Five tiles in a band would each be too small to
 * tell what they are of.
 *
 * Each tile says whether it is public or behind a kapit, because choosing
 * that is the whole point of being able to drag them, and a choice you
 * cannot see is one you will not make. Editing itself opens as a sheet: a
 * band is for looking at, and dragging needs room.
 *
 * This is the You screen only. Someone opening your pin on the map still
 * gets the carousel card, which is a different job: they are deciding
 * whether to kapit, and the held-back photos are the reason to.
 */
export default function GalleryCover({ photos, loading, onEdit }: {
  photos: GalleryPhoto[];
  loading: boolean;
  onEdit: () => void;
}) {
  const shown = photos.slice(0, 3);
  const extra = photos.length - shown.length;

  if (loading && photos.length === 0) {
    return <div className="gcov gcovwait" aria-hidden="true" />;
  }

  if (photos.length === 0) {
    return (
      <button type="button" className="gcovempty" onClick={onEdit}>
        <Icon name="plus" size={22} />
        <b>Add your photos</b>
        <span>Up to {MAX_PHOTOS}. The first two show to anyone.</span>
      </button>
    );
  }

  return (
    <div className="gcovwrap">
      <div className={`gcov gcov${Math.min(photos.length, 3)}`}>
        {shown.map((p, i) => (
          <div className="gcovcell" key={p.id}>
            {p.url
              ? <img src={p.url} alt="" draggable={false} />
              : <span className="gcovgone" />}
            <span className={i < PUBLIC_PHOTOS ? "gcovtag gcovpub" : "gcovtag"}>
              {i < PUBLIC_PHOTOS ? "Public" : "Kapits"}
            </span>
            {/* The count sits on the last tile shown, not on a tile of its
                own, so the band keeps the same shape at three photos and at
                five. */}
            {i === shown.length - 1 && extra > 0 && (
              <span className="gcovmore">+{extra}</span>
            )}
          </div>
        ))}
        <button type="button" className="gcovedit" onClick={onEdit} aria-label="Edit your photos">
          <Icon name="camera" size={18} />
        </button>
      </div>
      <p className="gcovnote">
        {photos.length === 1
          ? "This one shows to anyone. Add another and it goes public too."
          : "First two show to anyone. The rest open on a kapit. Tap the camera to reorder."}
      </p>
    </div>
  );
}
