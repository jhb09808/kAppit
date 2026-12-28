import { initialsOf } from "./Avatar";
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre resolves its tile-decoding worker from import.meta.url at runtime, which the
// bundler cannot see, so the file is never emitted. Import it as a bundled worker asset
// and tell MapLibre where it landed. Without this the basemap is blank in production.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(workerUrl);
import type { MapItem } from "../lib/types";
import { GLYPH } from "./Icon";
import "./MapView.css";

/** Brand palette applied to OpenFreeMap's positron tiles — land is abaca, roads linen. */
const P = { land: "#f5f0e3", land2: "#ece4d2", water: "#d9d2ea", park: "#dfe9d3", road: "#fdfbf4", major: "#fbf6ea", edge: "#ddd4c2", building: "#e8dfcf", label: "#665e75", halo: "#f5f0e3", boundary: "#c9bfd8" };

function recolor(map: maplibregl.Map) {
  for (const l of map.getStyle().layers) {
    const id = l.id.toLowerCase();
    const set = (p: string, v: unknown) => { try { (map as unknown as { setPaintProperty: (id: string, p: string, v: unknown) => void }).setPaintProperty(l.id, p, v); } catch { /* layer lacks this prop */ } };
    if (l.type === "background") set("background-color", P.land);
    else if (id.includes("water") && l.type === "fill") set("fill-color", P.water);
    else if (id.includes("water") && l.type === "line") set("line-color", P.water);
    else if (/park|green|wood|grass|forest|cemetery|golf|pitch|garden/.test(id) && l.type === "fill") set("fill-color", P.park);
    else if (/landuse|landcover|residential|industrial|commercial|school|hospital|retail/.test(id) && l.type === "fill") set("fill-color", P.land2);
    else if (id.includes("building") && l.type === "fill") { set("fill-color", P.building); set("fill-opacity", 0.45); }
    else if (/motorway|trunk|primary|highway/.test(id) && l.type === "line") set("line-color", id.includes("casing") ? P.edge : P.major);
    else if (/road|street|minor|service|path|tunnel|bridge|railway|transit|aeroway/.test(id) && l.type === "line") set("line-color", id.includes("casing") ? P.edge : P.road);
    else if (/boundary|admin/.test(id) && l.type === "line") set("line-color", P.boundary);
    else if (l.type === "symbol") { set("text-color", P.label); set("text-halo-color", P.halo); set("text-halo-width", 1.2); }
  }
}

/** The marker element: an outer shell MapLibre positions (never styled with transform), an inner .pin we can scale. */
function pinElement(item: MapItem, viewerOptedIntoDating: boolean): HTMLDivElement {
  const shell = document.createElement("div");
  shell.className = "pinshell";
  const el = document.createElement("div");
  shell.appendChild(el);
  if (item.kind === "person") {
    const p = item.data;
    const type = p.primary_type === "dating" && !viewerOptedIntoDating ? "friends" : p.primary_type;
    // A ring rather than a third badge. The pin already carries what they
    // are here for and a verified check, and a kapit is a fact about the whole
    // person rather than another attribute to tack on a corner.
    el.className = `pin person${p.primary_type === "free_now" ? " live" : ""}${p.is_kapit ? " kapit" : ""}`;
    // The pin is hand-built DOM because a MapLibre marker is not React, but
    // the initials rule is the one Avatar uses, so a face and a pin never
    // disagree about what someone's initials are.
    const initials = initialsOf(p.display_name);
    el.innerHTML = `${p.photo_url ? "" : initials}<span class="ty"><svg viewBox="0 0 24 24">${GLYPH[type]}</svg></span>${p.is_verified ? `<span class="ver"><svg viewBox="0 0 24 24">${GLYPH.check}</svg></span>` : ""}`;
    if (p.photo_url) el.style.backgroundImage = `url(${p.photo_url})`;
    else el.style.backgroundColor = ["#c98b6b", "#8a5a44", "#d9a37a", "#a8785a", "#7a5340"][p.id.charCodeAt(p.id.length - 1) % 5];
  } else if (item.kind === "event") {
    const food = item.data.category === "food_share";
    el.className = `pin ${food ? "food" : "event"}${item.data.is_live ? " live" : ""}`;
    el.innerHTML = `<svg viewBox="0 0 24 24">${GLYPH[item.data.category]}</svg>`;
  } else {
    el.className = "pin business";
    el.innerHTML = `<svg viewBox="0 0 24 24">${GLYPH[item.data.category]}</svg>`;
  }
  return shell;
}

/** Below this zoom, pins collapse to plain colored dots. */
const DOT_ZOOM = 12;

export type LocStatus = "idle" | "locating" | "granted" | "denied" | "error" | "insecure" | "unsupported";
export interface Located { lng: number; lat: number; accuracy: number }

/** Builds a ring of coordinates roughly `meters` from a point, for the preview circle. */
function ringAround(lng: number, lat: number, meters: number, steps = 72): [number, number][] {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    out.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return out;
}

interface Props {
  items: MapItem[];
  center: [number, number];
  selectedId: string | null;
  viewerOptedIntoDating: boolean;
  wantLocation: number;                       // bump this to ask for location (from a button)
  onSelect: (id: string) => void;
  onLocation: (me: Located | null, status: LocStatus) => void;
  onMoveEnd?: (bounds: maplibregl.LngLatBounds) => void;
  /** While the privacy scale is open: how far others could see you, and where. */
  preview?: { lng: number; lat: number; reach: number; pin?: { lng: number; lat: number } | null } | null;
  /** Your own public pin — what other people see. Null while you're hidden. */
  selfPin?: { lng: number; lat: number } | null;
}

export default function MapView({ items, center, selectedId, viewerOptedIntoDating, wantLocation, onSelect, onLocation, onMoveEnd, preview, selfPin }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const geo = useRef<maplibregl.GeolocateControl | null>(null);
  const markers = useRef<Map<string, maplibregl.Marker>>(new Map());
  const ghost = useRef<maplibregl.Marker | null>(null);
  const mine = useRef<maplibregl.Marker | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center, zoom: 13.3,
      attributionControl: { compact: true },
    });
    m.on("style.load", () => recolor(m));
    m.on("moveend", () => onMoveEnd?.(m.getBounds()));

    // The user's own location: MapLibre's control handles the prompt, the dot, the accuracy ring and following.
    const g = new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      trackUserLocation: true,
      showAccuracyCircle: false,
      showUserLocation: false,
      fitBoundsOptions: { maxZoom: 14.5 },
    });
    g.on("geolocate", (e) => onLocation({ lng: e.coords.longitude, lat: e.coords.latitude, accuracy: e.coords.accuracy }, "granted"));
    g.on("error", (e) => onLocation(null, e.code === 1 ? "denied" : "error"));
    g.on("trackuserlocationstart", () => onLocation(null, "locating"));
    m.addControl(g, "bottom-right");
    geo.current = g;
    map.current = m;
    setReady((r) => r + 1);
    return () => {
      for (const mk of markers.current.values()) mk.remove();
      markers.current.clear();
      geo.current = null;
      m.remove(); map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Your own pin, as everyone else sees it. Disappears the moment you hide.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (!selfPin) { mine.current?.remove(); mine.current = null; return; }
    if (!mine.current) {
      const el = document.createElement("div");
      el.className = "selfpin";
      el.title = "Your pin, as other people see it";
      mine.current = new maplibregl.Marker({ element: el }).setLngLat([selfPin.lng, selfPin.lat]).addTo(m);
    } else {
      mine.current.setLngLat([selfPin.lng, selfPin.lat]);
    }
  }, [selfPin, ready]);

  // What others see while the privacy scale is open: the reach, and the pin inside it.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const SRC = "privacy-reach";
    const clear = () => {
      if (m.getLayer(`${SRC}-line`)) m.removeLayer(`${SRC}-line`);
      if (m.getLayer(`${SRC}-fill`)) m.removeLayer(`${SRC}-fill`);
      if (m.getSource(SRC)) m.removeSource(SRC);
      ghost.current?.remove();
      ghost.current = null;
    };
    if (!preview) { clear(); return; }

    // Sources and layers can only be touched once the style has loaded, and `ready`
    // only means the map object exists. Adding too early throws and kills the map.
    let cancelled = false;
    const drawReach = () => {
      if (cancelled || map.current !== m) return;
      const data = {
        type: "Feature" as const, properties: {},
        geometry: { type: "Polygon" as const, coordinates: [ringAround(preview.lng, preview.lat, preview.reach)] },
      };
      const src = m.getSource(SRC) as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData(data);
        return;
      }
      m.addSource(SRC, { type: "geojson", data });
      m.addLayer({ id: `${SRC}-fill`, type: "fill", source: SRC, paint: { "fill-color": "#6a3fa0", "fill-opacity": 0.1 } });
      m.addLayer({ id: `${SRC}-line`, type: "line", source: SRC, paint: { "line-color": "#6a3fa0", "line-width": 2, "line-dasharray": [2, 2], "line-opacity": 0.65 } });
    };
    if (m.isStyleLoaded()) drawReach(); else m.once("style.load", drawReach);

    // the marker needs no style, so it can go on straight away
    if (!preview.pin) {
      ghost.current?.remove();
      ghost.current = null;
    } else if (!ghost.current) {
      const el = document.createElement("div");
      el.className = "ghostpin";
      el.title = "Where other people see you";
      ghost.current = new maplibregl.Marker({ element: el }).setLngLat([preview.pin.lng, preview.pin.lat]).addTo(m);
    } else {
      ghost.current.setLngLat([preview.pin.lng, preview.pin.lat]);
    }
    return () => { cancelled = true; clear(); };
  }, [preview, ready]);

  // ask for location when the screen asks us to (button tap, or remembered grant)
  useEffect(() => {
    if (!wantLocation || !geo.current) return;
    if (!window.isSecureContext) { onLocation(null, "insecure"); return; }
    if (!("geolocation" in navigator)) { onLocation(null, "unsupported"); return; }
    const g = geo.current;
    const kick = () => g.trigger();
    if (map.current?.loaded()) kick(); else map.current?.once("load", kick);
  }, [wantLocation, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // sync markers with items
  useEffect(() => {
    const m = map.current; if (!m) return;
    void ready;
    const seen = new Set<string>();
    for (const it of items) {
      seen.add(it.id);
      if (markers.current.has(it.id)) continue;
      const shell = pinElement(it, viewerOptedIntoDating);
      shell.addEventListener("click", (e) => { e.stopPropagation(); onSelect(it.id); });
      markers.current.set(it.id, new maplibregl.Marker({ element: shell }).setLngLat([it.lng, it.lat]).addTo(m));
    }
    for (const [id, mk] of markers.current) if (!seen.has(id)) { mk.remove(); markers.current.delete(id); }
  }, [items, viewerOptedIntoDating, onSelect, ready]);

  // selection
  useEffect(() => {
    for (const [id, mk] of markers.current) mk.getElement().firstElementChild?.classList.toggle("sel", id === selectedId);
  }, [selectedId]);

  // zoom-level collapse
  useEffect(() => {
    const m = map.current; if (!m) return;
    const apply = () => { const dots = m.getZoom() < DOT_ZOOM; for (const mk of markers.current.values()) mk.getElement().firstElementChild?.classList.toggle("dot", dots); };
    m.on("zoom", apply); apply();
    return () => { m.off("zoom", apply); };
  }, [items, ready]);

  return <div className="mapwrap"><div ref={el} className="map" /></div>;
}
