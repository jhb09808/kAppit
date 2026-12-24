import { useState } from "react";
import { useGallery } from "../lib/gallery";
import { useProfileCard } from "../lib/card";
import "./ProfileCard.css";

/**
 * The part of a profile that is not public.
 *
 * Sits under the bio on a person's card. Locked, it says what is behind the
 * kapit; unlocked, it shows it. It deliberately does not blur or pixelate
 * anything: a blurred photo is still a photo sent to someone who was not
 * allowed to have it, and a count of photos is itself something a stranger
 * cannot be told, since the rows are hidden from them.
 */
export default function ProfileCard({ userId, firstName }: { userId: string; firstName: string }) {
  const card = useProfileCard(userId);
  const { photos } = useGallery(card?.unlocked ? userId : null);
  const [open, setOpen] = useState<string | null>(null);

  if (!card) return null;

  if (!card.unlocked) {
    return (
      <div className="pcard pclocked">
        <div className="pclockrow">
          <span className="pclockicon" aria-hidden="true">
            <svg width="13" height="15" viewBox="0 0 13 15" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="1" y="6" width="11" height="8" rx="2" />
              <path d="M3.6 6V4.2a2.9 2.9 0 0 1 5.8 0V6" />
            </svg>
          </span>
          <div>
            <div className="t-label">Once you both kapit</div>
            <p className="t-caption">
              {firstName}'s town and their photos show here. Yours show to them.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const shown = photos.filter((p) => p.url);

  return (
    <div className="pcard">
      {card.cityPh && (
        <div className="pctown">
          <div className="t-label">Hometown</div>
          <div className="pctownv">{card.cityPh}</div>
        </div>
      )}

      {shown.length > 0 && (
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
        </div>
      )}

      {!card.cityPh && shown.length === 0 && (
        <p className="t-caption pcempty">{firstName} has not added a town or photos yet.</p>
      )}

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
