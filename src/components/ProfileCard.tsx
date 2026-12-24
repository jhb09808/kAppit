import { useState } from "react";
import { PUBLIC_PHOTOS, useGallery } from "../lib/gallery";
import { useCard } from "../lib/card";
import "./ProfileCard.css";

/**
 * Someone's photos, on their card.
 *
 * Their name, province, town, line and what they are here for are all public
 * and sit above this, in the card's own header and body. The only thing a
 * kapit changes is how many photos there are: two for anyone, five once you
 * are kapits, and the owner decides which two are the public ones by ordering
 * them.
 *
 * Nothing is blurred or pixelated. A blurred photo is still a photo sent to
 * someone who was not allowed to have it; the locked ones were never fetched.
 */
export default function ProfileCard({ userId, firstName }: { userId: string; firstName: string }) {
  const { unlocked, photoCount } = useCard(userId);
  const { photos } = useGallery(userId, unlocked);
  const [open, setOpen] = useState<string | null>(null);

  const shown = photos.filter((p) => p.url);
  if (shown.length === 0) return null;

  // What the viewer is not being shown. The rows were already withheld; this
  // is the count the view reported, so the tile states a true number rather
  // than assuming everyone has filled all five.
  const held = unlocked ? 0 : Math.max(0, photoCount - PUBLIC_PHOTOS);

  return (
    <div className="pcard">
      <div className="pcgal">
        {shown.map((p) => (
          <button
            key={p.id}
            type="button"
            className="pcgcell"
            onClick={() => setOpen(p.url)}
            aria-label={`Photo from ${firstName}`}
          >
            <img src={p.url!} alt="" loading="lazy" />
          </button>
        ))}

        {held > 0 && (
          <div className="pcgcell pclocked">
            <span className="pclockicon" aria-hidden="true">
              <svg width="15" height="17" viewBox="0 0 13 15" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="1" y="6" width="11" height="8" rx="2" />
                <path d="M3.6 6V4.2a2.9 2.9 0 0 1 5.8 0V6" />
              </svg>
            </span>
            <span className="pclocktext">{held} more<br />once you kapit</span>
          </div>
        )}
      </div>

      {open && (
        // Tapping anywhere closes it. No chrome, because the photo is the
        // whole content and a close button would cover part of it on a phone.
        <div className="pclightbox" role="dialog" onClick={() => setOpen(null)}>
          <img src={open} alt="" />
        </div>
      )}
    </div>
  );
}
