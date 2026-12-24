import { useState } from "react";
import "./Avatar.css";

/**
 * One face, everywhere.
 *
 * Initials were being worked out in six places with three different rules:
 * some split on spaces, some took the first two letters of the whole name, so
 * "Danny C." came out as DC in one view and DA in another. Photos were read in
 * exactly one of those six. This is the one place either happens.
 */

export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "KB";                 // Kababayan
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export default function Avatar({
  name, photoUrl, size = 44, square = false, className = "",
}: {
  name: string | null | undefined;
  photoUrl?: string | null;
  size?: number;
  square?: boolean;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);

  const style = {
    width: size,
    height: size,
    // The initials have to shrink with the circle or they spill out of it.
    fontSize: Math.round(size * 0.38),
    borderRadius: square ? Math.round(size * 0.24) : "50%",
  };

  // A photo can 404: a moderator removed it, an upload left an orphan, the
  // bucket moved. Falling back to initials beats a broken-image glyph where a
  // face should be, and this is the only place that has to know about it.
  if (photoUrl && !broken) {
    return (
      <img
        className={`avatar ${className}`}
        style={style}
        src={photoUrl}
        onError={() => setBroken(true)}
        // Decorative: the name is always beside it in the markup, so a screen
        // reader announcing it twice is noise.
        alt=""
        loading="lazy"
      />
    );
  }

  return (
    <span className={`avatar initials ${className}`} style={style} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}
