import { useRef, useState } from "react";
import type { Profile } from "../lib/types";
import { PERSON_TYPE_LABEL } from "./Icon";
import { fromLine } from "../lib/ph";
import { PUBLIC_PHOTOS, useGallery } from "../lib/gallery";
import { useCard } from "../lib/card";
import Avatar from "./Avatar";
import "./PersonCard.css";

/**
 * A person, opened.
 *
 * A full-bleed carousel of their photos, their avatar straddling the seam
 * below it, then name, what they are here for, where they are from, and their
 * line, on a panel of brand colour.
 *
 * The photos you have not earned are dark slides with a lock, not blurred
 * copies of the real ones. That is not a stylistic choice: profile_photos
 * never sends those rows to you, so there is nothing here to blur. The slides
 * exist because the card knows how many photos there are in total, and a
 * person swiping to the end should learn that there is more rather than
 * assume they have seen everything.
 */
export default function PersonCard({ person, miles }: { person: Profile; miles: number }) {
  const { unlocked, photoCount } = useCard(person.id);
  const { photos } = useGallery(person.id, unlocked);
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLDivElement>(null);

  const open = photos.filter((p) => p.url);
  const locked = unlocked ? 0 : Math.max(0, photoCount - PUBLIC_PHOTOS);
  const total = open.length + locked;

  // Which slide is in view. Read from the scroll position rather than tracked
  // on tap, so a flick lands the dots in the right place too.
  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    setAt(Math.round(el.scrollLeft / el.clientWidth));
  };

  const goTo = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="pcard">
      {total > 0 && (
        <div className="pcphotos">
          <div className="pcstrip" ref={strip} onScroll={onScroll}>
            {open.map((p) => (
              <div className="pcslide" key={p.id}>
                <img src={p.url!} alt="" draggable={false} />
              </div>
            ))}
            {Array.from({ length: locked }, (_, i) => (
              <div className="pcslide pclocked" key={`locked-${i}`}>
                <svg width="46" height="52" viewBox="0 0 13 15" fill="none"
                     stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                  <rect x="1" y="6" width="11" height="8" rx="2.2" />
                  <path d="M3.6 6V4.2a2.9 2.9 0 0 1 5.8 0V6" />
                </svg>
                <span className="pclocktext">Kapit to see</span>
              </div>
            ))}
          </div>

          {total > 1 && (
            <div className="pcdots" role="tablist" aria-label="Photos">
              {Array.from({ length: total }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === at}
                  aria-label={`Photo ${i + 1} of ${total}`}
                  className={i === at ? "on" : undefined}
                  onClick={() => goTo(i)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className={total > 0 ? "pcpanel" : "pcpanel bare"}>
        <div className="pcav">
          <Avatar name={person.display_name} photoUrl={person.photo_url} size={104} />
        </div>

        <h2 className="pcname">{person.display_name}</h2>

        <div className="pcmeta">
          <span>{PERSON_TYPE_LABEL[person.primary_type]}</span>
          {fromLine(person.region_ph, person.city_ph) && (
            <span>{fromLine(person.region_ph, person.city_ph)}</span>
          )}
          <span className="pcmi">{miles.toFixed(1)} mi</span>
        </div>

        {person.bio && <p className="pcbio">{person.bio}</p>}
      </div>
    </div>
  );
}
