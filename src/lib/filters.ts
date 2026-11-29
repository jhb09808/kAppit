import type { BusinessCategory, EventCategory, Gender, MapItem, PersonType } from "./types";
import { sabitIsOpen, type Social } from "./social";

/** The detailed filters behind the Filters button. The quick chips on the map
 *  still handle kind, new arrivals and distance; these narrow within that. */
export interface AdvFilters {
  // people
  regions: string[];
  personTypes: PersonType[];
  verifiedOnly: boolean;
  // dating layer — only ever applied for a viewer who has opted into dating themselves
  genders: Gender[];
  ageMin: number;
  ageMax: number;
  // events
  eventCats: EventCategory[];
  seats: "any" | "available" | "full" | "sabit";
  whenIn: "any" | "today" | "week";
  openToEveryone: boolean;
  // businesses
  bizCats: BusinessCategory[];
  openNow: boolean;
  filipinoOwned: boolean;
}

export const AGE_FLOOR = 18;
export const AGE_CEIL = 75;

export const NO_FILTERS: AdvFilters = {
  regions: [], personTypes: [], verifiedOnly: false,
  genders: [], ageMin: AGE_FLOOR, ageMax: AGE_CEIL,
  eventCats: [], seats: "any", whenIn: "any", openToEveryone: false,
  bizCats: [], openNow: false, filipinoOwned: false,
};

/** How many things the person has actually narrowed, for the badge on the button. */
export function activeCount(f: AdvFilters, dating: boolean): number {
  let n = 0;
  if (f.regions.length) n++;
  if (f.personTypes.length) n++;
  if (f.verifiedOnly) n++;
  if (dating && f.genders.length) n++;
  if (dating && (f.ageMin !== AGE_FLOOR || f.ageMax !== AGE_CEIL)) n++;
  if (f.eventCats.length) n++;
  if (f.seats !== "any") n++;
  if (f.whenIn !== "any") n++;
  if (f.openToEveryone) n++;
  if (f.bizCats.length) n++;
  if (f.openNow) n++;
  if (f.filipinoOwned) n++;
  return n;
}

export const ageOf = (birthYear: number | null): number | null =>
  birthYear == null ? null : new Date().getFullYear() - birthYear;

/** Parses the "7 AM – 9 PM" strings the seed uses, including past-midnight ranges. */
export function openNow(hours: string | null, now = new Date()): boolean {
  if (!hours) return false;
  const m = hours.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (!m) return false;
  const to24 = (h: string, mer: string) => (parseInt(h, 10) % 12) + (/pm/i.test(mer) ? 12 : 0);
  const from = to24(m[1], m[3]) * 60 + (m[2] ? +m[2] : 0);
  const to = to24(m[4], m[6]) * 60 + (m[5] ? +m[5] : 0);
  const cur = now.getHours() * 60 + now.getMinutes();
  return to > from ? cur >= from && cur < to : cur >= from || cur < to;
}

const withinDays = (iso: string, days: number) => {
  const t = new Date(iso).getTime() - Date.now();
  return t < days * 86_400_000;
};

/**
 * @param dating whether the VIEWER has opted into dating. Gender and age are ignored
 *   entirely when false, and only ever match people who opted in themselves.
 */
export function matchesAdv(it: MapItem, f: AdvFilters, social: Social, dating: boolean): boolean {
  if (it.kind === "person") {
    const p = it.data;
    if (f.regions.length && !(p.region_ph && f.regions.includes(p.region_ph))) return false;
    if (f.personTypes.length && !f.personTypes.includes(p.primary_type)) return false;
    if (f.verifiedOnly && !p.is_verified) return false;
    if (dating) {
      const narrowed = f.genders.length > 0 || f.ageMin !== AGE_FLOOR || f.ageMax !== AGE_CEIL;
      if (narrowed) {
        if (!p.open_to_dating) return false;
        if (f.genders.length && !(p.gender && f.genders.includes(p.gender))) return false;
        const age = ageOf(p.birth_year);
        if (age == null || age < f.ageMin || age > f.ageMax) return false;
      }
    }
    return true;
  }

  if (it.kind === "event") {
    const e = it.data;
    if (f.eventCats.length && !f.eventCats.includes(e.category)) return false;
    if (f.openToEveryone && !e.open_to_everyone) return false;
    if (f.whenIn === "today" && !e.is_live) return false;
    if (f.whenIn === "week" && !withinDays(e.starts_at, 7)) return false;
    if (f.seats !== "any") {
      const total = e.seats_total;
      const left = total == null ? Infinity : total - e.seats_taken;
      if (f.seats === "available" && left <= 0) return false;
      if (f.seats === "full" && left > 0) return false;
      if (f.seats === "sabit" && !(left <= 0 && sabitIsOpen(e, social))) return false;
    }
    return true;
  }

  const b = it.data;
  if (f.bizCats.length && !f.bizCats.includes(b.category)) return false;
  if (f.filipinoOwned && !b.is_filipino_owned) return false;
  if (f.openNow && !openNow(b.hours)) return false;
  return true;
}
