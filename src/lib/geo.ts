/**
 * Location privacy.
 *
 * Every person, meal and event is shown at an APPROXIMATE position: a random offset
 * of roughly 200–400 m from the real coordinate. The offset is derived from the record
 * id, so it is stable across renders and reloads — a pin that wandered between
 * refreshes could be averaged back to the real spot. Exact coordinates never reach
 * the client for people; for meals and events they are released only to guests the
 * konduktor has confirmed.
 *
 * In production this jitter runs server-side (Postgres function); this client copy
 * exists so seed/dev data behaves the same way.
 */

/**
 * How far off a person chooses to sit. Band 0 is the floor everyone gets; the
 * scale only ever widens it, never tightens it below the baseline.
 *
 * Both the angle and the distance are derived from hash(id + band), so changing
 * band moves the pin to an unrelated direction as well as an unrelated distance.
 * If only the distance changed, two observed pins would lie on one ray from the
 * real position and could be solved back to it almost exactly.
 */
export const PRIVACY_BANDS = [
  { min: 200, max: 400, label: "Standard", blurb: "About two blocks from where you are" },
  { min: 400, max: 800, label: "Wider", blurb: "Up to about a quarter mile away" },
  { min: 800, max: 1600, label: "Wide", blurb: "Up to about a mile away" },
  { min: 1600, max: 3200, label: "Widest", blurb: "Up to about two miles away" },
] as const;

export const bandOf = (b: number) => PRIVACY_BANDS[Math.min(Math.max(0, b | 0), PRIVACY_BANDS.length - 1)];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function jitter(id: string, lng: number, lat: number, band = 0): { lng: number; lat: number } {
  const { min, max } = bandOf(band);
  const h = hash(`${id}:${band}`);
  const angle = ((h % 3600) / 3600) * Math.PI * 2;
  const dist = min + ((h >>> 12) % (max - min));
  const dLat = (dist * Math.cos(angle)) / 111_320;
  const dLng = (dist * Math.sin(angle)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { lng: lng + dLng, lat: lat + dLat };
}

/** Distance in miles between two coordinates. */
export function milesBetween(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
