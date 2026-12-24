import Avatar from "./Avatar";
import type { MapItem } from "../lib/types";
import { BUSINESS_CATEGORY_LABEL, EVENT_CATEGORY_LABEL, GLYPH, PERSON_TYPE_LABEL } from "./Icon";

/** Shared row furniture for every board in the handrail. */

const when = (iso: string) => `${new Date(iso).toLocaleDateString(undefined, { weekday: "short" })} ${new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;

export function title(it: MapItem) {
  return it.kind === "person" ? it.data.display_name : it.kind === "event" ? it.data.title : it.data.name;
}

export function subtitle(it: MapItem) {
  if (it.kind === "person") return [PERSON_TYPE_LABEL[it.data.primary_type], it.data.region_ph].filter(Boolean).join(" · ");
  if (it.kind === "event") {
    const e = it.data;
    const seats = e.seats_total != null ? `${e.seats_total - e.seats_taken} of ${e.seats_total} seats left` : `${e.seats_taken} going`;
    return `${EVENT_CATEGORY_LABEL[e.category]} · ${e.is_live ? "Tonight" : when(e.starts_at)} · ${seats}`;
  }
  return `${BUSINESS_CATEGORY_LABEL[it.data.category]}${it.data.hours ? ` · ${it.data.hours}` : ""}`;
}

export function glyph(it: MapItem) {
  return it.kind === "person" ? GLYPH[it.data.primary_type] : it.kind === "event" ? GLYPH[it.data.category] : GLYPH[it.data.category];
}

export function thumbClass(it: MapItem) {
  return it.kind === "person" ? "person" : it.kind === "event" ? (it.data.category === "food_share" ? "food" : "event") : "business";
}

export function thumb(it: MapItem) {
  // A person is a face; an event or a business is its category glyph.
  if (it.kind === "person") {
    return (
      <Avatar
        name={it.data.display_name}
        photoUrl={it.data.photo_url}
        size={44}
        className={`thumb ${thumbClass(it)}`}
      />
    );
  }
  return (
    <div
      className={`thumb ${thumbClass(it)}`}
      dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 24 24">${glyph(it)}</svg>` }}
    />
  );
}

export function clockOf(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
