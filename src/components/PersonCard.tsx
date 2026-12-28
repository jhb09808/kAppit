import { useEffect, useRef, useState } from "react";
import type React from "react";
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
export default function PersonCard({ person, miles, action }: {
  person: Profile;
  miles: number;
  /** The kapit or message control. It lives in DetailView, which owns the
   *  request logic, but it belongs on the panel directly under where someone
   *  is from: that pair is the whole decision a stranger is making. */
  action?: React.ReactNode;
}) {
  const { unlocked, photoCount, note, kapitCount, kapitsSince } = useCard(person.id);
  const { photos } = useGallery(person.id, unlocked);
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  /** null when closed; otherwise which slide the full screen view opened on,
   *  or "avatar" for the profile photo. */
  const [full, setFull] = useState<number | "avatar" | null>(null);
  const [more, setMore] = useState(false);

  // Open on the first photo. A snap container restores whatever scroll
  // position the browser remembers for it, and when the card is reopened for
  // a different person that is somebody else's slide number.
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollTop = 0;
    setAt(0);
  }, [person.id]);

  const open = photos.filter((p) => p.url);
  const locked = unlocked ? 0 : Math.max(0, photoCount - PUBLIC_PHOTOS);
  const total = open.length + locked;

  // Which slide is in view. Read from the scroll position rather than tracked
  // on tap, so a flick lands the dots in the right place too.
  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    setAt(Math.round(el.scrollTop / el.clientHeight));
  };

  const goTo = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ top: i * el.clientHeight, behavior: "smooth" });
  };

  return (
    <div className="pcard">
      {total > 0 && (
        <div className="pcphotos">
          <div className="pcstrip" ref={strip} onScroll={onScroll}>
            {open.map((p, i) => (
              <button type="button" className="pcslide" key={p.id}
                      aria-label={`Photo ${i + 1} of ${total}, full screen`}
                      onClick={() => setFull(i)}>
                <img src={p.url!} alt="" draggable={false} />
              </button>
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
        {/* The note sits over the avatar, where the eye already is. It is
            absolutely positioned, so the wrapper has no size of its own and
            the bubble itself has to be the tap target. */}
        <div className="pcavwrap">
          {note && <div className="pcnote">{note}</div>}
          <button type="button" className="pcav"
                  aria-label={`${person.display_name}, profile photo full screen`}
                  onClick={() => setFull("avatar")}>
            <Avatar name={person.display_name} photoUrl={person.photo_url} size={104} />
          </button>
        </div>

        <h2 className="pcname">{person.display_name}</h2>

        <div className="pcmeta">
          <span>{PERSON_TYPE_LABEL[person.primary_type]}</span>
          {fromLine(person.region_ph, person.city_ph) && (
            <span>{fromLine(person.region_ph, person.city_ph)}</span>
          )}
          <span className="pcmi">{miles.toFixed(1)} mi</span>
        </div>

        {/* Nothing at zero. A new person reads as having nobody rather than
            as being new, and that is a judgement the card should not make. */}
        {(kapitCount > 0 || kapitsSince) && (
          <div className="pckap">
            {kapitCount > 0 && (
              <span>{kapitCount} {kapitCount === 1 ? "kapit" : "kapits"}</span>
            )}
            {kapitsSince && <span className="pcsince">Kapits since {since(kapitsSince)}</span>}
          </div>
        )}

        {action && <div className="pcact">{action}</div>}

        {person.bio && (
          // Clamped, because a 300 character bio pushes the Kapit button off
          // a phone screen, and the button is the entire point of the card.
          // Four lines is roughly where a bio stops being a greeting and
          // starts being a paragraph.
          <>
            <p className={more ? "pcbio" : "pcbio clamp"}>{person.bio}</p>
            {!more && person.bio.length > 150 && (
              <button type="button" className="pcmore" onClick={() => setMore(true)}>
                Read more
              </button>
            )}
          </>
        )}
      </div>

      {full !== null && (
        <FullScreen
          photos={open.map((p) => p.url!)}
          locked={locked}
          avatar={person.photo_url}
          name={person.display_name}
          start={full}
          onClose={() => setFull(null)}
        />
      )}
    </div>
  );
}

/**
 * One photo, the whole screen, still swipeable.
 *
 * The locked slides are here too. Stopping the swipe at the last photo you
 * are allowed would be tidier, but it would also quietly teach a stranger
 * that the gallery ends where it does not, and the point of the lock is that
 * somebody knows there is more.
 */
function FullScreen({
  photos, locked, avatar, name, start, onClose,
}: {
  photos: string[];
  locked: number;
  avatar: string | null;
  name: string;
  start: number | "avatar";
  onClose: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const isAvatar = start === "avatar";
  const total = photos.length + locked;
  const [at, setAt] = useState(isAvatar ? 0 : (start as number));

  // Jump to the slide that was tapped, before the first paint the viewer
  // sees, so it does not animate across from the first photo.
  useEffect(() => {
    if (isAvatar) return;
    const el = strip.current;
    if (el) el.scrollTop = (start as number) * el.clientHeight;
  }, [isAvatar, start]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (isAvatar) return;
      // Down and up, because the strip does. Left and right still work, since
      // an arrow key is about stepping through rather than about a direction.
      const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1
                 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      const el = strip.current;
      if (!el) return;
      const next = Math.round(el.scrollTop / el.clientHeight) + step;
      if (next >= 0 && next < total) el.scrollTo({ top: next * el.clientHeight, behavior: "smooth" });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [isAvatar, total, onClose]);

  const onScroll = () => {
    const el = strip.current;
    if (el) setAt(Math.round(el.scrollTop / el.clientHeight));
  };

  return (
    <div className="pcfull" role="dialog" aria-modal="true" aria-label={isAvatar ? "Profile photo" : "Photos"}
         onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pcftop">
        <span className="pcfcount">{isAvatar ? "Profile photo" : `${at + 1} of ${total}`}</span>
        <button type="button" className="pcfclose" aria-label="Close" onClick={onClose}>×</button>
      </div>

      <div className="pcfstrip" ref={strip} onScroll={isAvatar ? undefined : onScroll}>
        {isAvatar ? (
          <div className="pcfslide pcfav">
            {avatar
              ? <img src={avatar} alt="" />
              : <Avatar name={name} photoUrl={null} size={240} />}
          </div>
        ) : (
          <>
            {photos.map((url, i) => (
              <div className="pcfslide" key={i}><img src={url} alt="" /></div>
            ))}
            {Array.from({ length: locked }, (_, i) => (
              <div className="pcfslide pcflocked" key={`l-${i}`}>
                <svg width="58" height="66" viewBox="0 0 13 15" fill="none"
                     stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
                  <rect x="1" y="6" width="11" height="8" rx="2.2" />
                  <path d="M3.6 6V4.2a2.9 2.9 0 0 1 5.8 0V6" />
                </svg>
                <span className="pcflocktext">Kapit to see</span>
              </div>
            ))}
          </>
        )}
      </div>

      {!isAvatar && total > 1 && (
        <div className="pcfdots">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i === at ? "on" : undefined} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Month and year. A kapit made last week and one made in March are the same
 *  kind of fact on a profile, and a day number invites arithmetic nobody is
 *  doing. */
function since(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
