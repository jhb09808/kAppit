/**
 * Where people are from.
 *
 * The province is a choice; the city or town is typed. There are 82 provinces
 * and more than sixteen hundred cities and municipalities, so one of those is
 * a list and the other is a text box.
 *
 * Metro Manila is on the list and is not a province. It is the National
 * Capital Region, sixteen cities with no provincial government. Leaving it off
 * would send a large share of the diaspora looking for Manila under a
 * province that does not contain it.
 *
 * Source: the 82 provinces as of 2022, after Maguindanao split into del Norte
 * and del Sur. If that number changes, this list is the only place to edit.
 */
export const PROVINCES: readonly string[] = [
  "Metro Manila",
  "Abra", "Agusan del Norte", "Agusan del Sur", "Aklan", "Albay", "Antique",
  "Apayao", "Aurora", "Basilan", "Bataan", "Batanes", "Batangas", "Benguet",
  "Biliran", "Bohol", "Bukidnon", "Bulacan", "Cagayan", "Camarines Norte",
  "Camarines Sur", "Camiguin", "Capiz", "Catanduanes", "Cavite", "Cebu",
  "Cotabato", "Davao de Oro", "Davao del Norte", "Davao del Sur",
  "Davao Occidental", "Davao Oriental", "Dinagat Islands", "Eastern Samar",
  "Guimaras", "Ifugao", "Ilocos Norte", "Ilocos Sur", "Iloilo", "Isabela",
  "Kalinga", "La Union", "Laguna", "Lanao del Norte", "Lanao del Sur", "Leyte",
  "Maguindanao del Norte", "Maguindanao del Sur", "Marinduque", "Masbate",
  "Misamis Occidental", "Misamis Oriental", "Mountain Province",
  "Negros Occidental", "Negros Oriental", "Northern Samar", "Nueva Ecija",
  "Nueva Vizcaya", "Occidental Mindoro", "Oriental Mindoro", "Palawan",
  "Pampanga", "Pangasinan", "Quezon", "Quirino", "Rizal", "Romblon", "Samar",
  "Sarangani", "Siquijor", "Sorsogon", "South Cotabato", "Southern Leyte",
  "Sultan Kudarat", "Sulu", "Surigao del Norte", "Surigao del Sur", "Tarlac",
  "Tawi-Tawi", "Zambales", "Zamboanga del Norte", "Zamboanga del Sur",
  "Zamboanga Sibugay",
];

const SET = new Set(PROVINCES.map((p) => p.toLowerCase()));

/** True for a value the dropdown can show as a normal option. */
export const isProvince = (v: string | null | undefined) =>
  !!v && SET.has(v.trim().toLowerCase());

/**
 * "Pili, Camarines Sur", or whichever half exists.
 *
 * Six screens showed region_ph on its own. They all call this instead, so a
 * city appears everywhere at once and nowhere twice.
 */
export function fromLine(region?: string | null, city?: string | null): string {
  return [city?.trim(), region?.trim()].filter(Boolean).join(", ");
}
