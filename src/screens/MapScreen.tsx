import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import MapView, { type LocStatus, type Located } from "../components/MapView";
import DetailView from "../components/DetailView";
import { BUSINESS_CATEGORY_LABEL, EVENT_CATEGORY_LABEL, Icon, PERSON_TYPE_LABEL, Wordmark } from "../components/Icon";
import { HOME } from "../lib/seed";
import { useUserId } from "../lib/auth";
import Avatar from "../components/Avatar";
import { pushLocation, useMapPrefs } from "../lib/profile";
import { useFeed } from "../lib/data";
import type { MapItem } from "../lib/types";
import { useSettings } from "../lib/settings";
import { bandOf, jitter, milesBetween } from "../lib/geo";
import PinPrivacy from "../components/PinPrivacy";
import { NO_FILTERS, activeCount, matchesAdv, type AdvFilters } from "../lib/filters";
import { hiddenByBlock, useBlocks } from "../lib/safety";
import { ME, useSocial } from "../lib/social";
import FilterSheet from "../components/FilterSheet";
import "./MapScreen.css";

type Filter = "all" | "people" | "events" | "food" | "businesses" | "new" | "near";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" }, { id: "people", label: "People" }, { id: "events", label: "Events" },
  { id: "food", label: "Food share" }, { id: "businesses", label: "Businesses" }, { id: "new", label: "New arrivals" }, { id: "near", label: "Within 1 mi" },
];

/** Everything a person could reasonably type to find this thing. */
function haystack(it: MapItem): string {
  if (it.kind === "person") {
    const p = it.data;
    return [p.display_name, p.bio, p.region_ph, PERSON_TYPE_LABEL[p.primary_type], p.is_new_arrival ? "new arrival" : ""].filter(Boolean).join(" ").toLowerCase();
  }
  if (it.kind === "event") {
    const e = it.data;
    return [e.title, e.description, e.venue, EVENT_CATEGORY_LABEL[e.category], e.host?.display_name, e.is_live ? "tonight live" : ""].filter(Boolean).join(" ").toLowerCase();
  }
  const b = it.data;
  return [b.name, b.description, b.address, BUSINESS_CATEGORY_LABEL[b.category], b.is_filipino_owned ? "filipino-owned" : ""].filter(Boolean).join(" ").toLowerCase();
}

export default function MapScreen() {
  const nav = useNavigate();
  const { settings, update } = useSettings();
  const blocks = useBlocks();
  // The server already drops blocked people from public_profiles; this keeps
  // seed mode filtered and covers anything cached from before the block.
  const blockedIds = blocks.live ? blocks.ids : settings.blocked;
  const [me, setMe] = useState<Located | null>(null);
  const [locStatus, setLocStatus] = useState<LocStatus>("idle");
  const [wantLocation, setWantLocation] = useState(0);
  const requestLocation = useCallback(() => setWantLocation((n) => n + 1), []);
  const onLocation = useCallback((fix: Located | null, status: LocStatus) => {
    setLocStatus(status);
    if (fix) { setMe(fix); try { localStorage.setItem("kappit.location.granted", "1"); } catch { /* private mode */ } }
  }, []);
  // granted before → ask the browser silently this time
  useEffect(() => { try { if (localStorage.getItem("kappit.location.granted") === "1") requestLocation(); } catch { /* ignore */ } }, [requestLocation]);
  const center = useMemo<[number, number]>(() => (me ? [me.lng, me.lat] : HOME), [me]);
  // You are not someone you can browse, tap or kapit. You're the dot, plus the
  // public pin below. Everything else on the map is other people.
  const feed = useFeed();
  const uid = useUserId();
  const map = useMapPrefs();

  /**
   * Your pin follows you, but only while you are visible: hiding yourself has to
   * stop the writes as well as the drawing, or the database keeps a trail.
   * pushLocation throttles, so a GPS tick every few seconds is not a write.
   */
  useEffect(() => {
    if (!uid || !me || !map.visible) return;
    void pushLocation(me.lng, me.lat);
  }, [uid, me, map.visible]);

  /** You are the dot and the public pin below, never a row you can browse or kapit. */
  const items = useMemo(
    () => feed.items.filter((it) => !(it.kind === "person" && (it.data.id === ME || it.data.id === uid))),
    [feed.items, uid],
  );
  const [filters, setFilters] = useState<Set<Filter>>(new Set(["all"]));
  /** Tonight hands an item back here to be opened, since the map is where a
   *  thing opens and the board under it is where it is read. */
  const handedBack = (useLocation().state as { open?: string } | null)?.open ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(handedBack);

  const [q, setQ] = useState("");
  const [adv, setAdv] = useState<AdvFilters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const [priv, setPriv] = useState(false);
  /** Hiding yourself costs you the people layer unless you pay for discrete mode.
   *  Events and businesses stay open either way — nobody should have to be visible
   *  to look up a bakery. */
  const hiddenFromPeople = !map.visible && !settings.premium;
  const social = useSocial();
  const dating = settings.openToDating;
  const advCount = activeCount(adv, dating);
  /** Every home region actually present, so the chips never offer an empty filter. */
  const regions = useMemo(
    () => [...new Set(items.flatMap((it) => (it.kind === "person" && it.data.region_ph ? [it.data.region_ph] : [])))].sort(),
    [items],
  );
  const query = q.trim().toLowerCase();

  const toggle = (f: Filter) => setFilters((s) => {
    const n = new Set(s);
    if (f === "all") return new Set<Filter>(["all"]);
    n.delete("all"); n.has(f) ? n.delete(f) : n.add(f);
    return n.size ? n : new Set<Filter>(["all"]);
  });

  const shown = useMemo(() => {
    const c = { lng: center[0], lat: center[1] };
    const byKind = (["people", "events", "food", "businesses", "new"] as Filter[]).some((k) => filters.has(k));
    return items.filter((it) => {
      if (filters.has("near") && milesBetween(it, c) > 1) return false;
      if (byKind && !(
        (filters.has("people") && it.kind === "person")
        || (filters.has("events") && it.kind === "event")
        || (filters.has("food") && it.kind === "event" && it.data.category === "food_share")
        || (filters.has("businesses") && it.kind === "business")
        || (filters.has("new") && it.kind === "person" && it.data.is_new_arrival)
      )) return false;
      if (hiddenByBlock(it, blockedIds)) return false;
      if (hiddenFromPeople && it.kind === "person") return false;
      if (!matchesAdv(it, adv, social, dating)) return false;
      return !query || haystack(it).includes(query);
    });
  }, [items, filters, query, center, adv, social, dating, hiddenFromPeople, blockedIds]);


  // Starting a search used to haul the sheet open. The board is always
  // visible now, so the only thing worth doing is clearing whatever was
  // opened, which would otherwise sit over the results.
  const hadQuery = useRef(false);
  useEffect(() => { if (query && !hadQuery.current) setSelectedId(null); hadQuery.current = !!query; }, [query]);

  const selected = shown.find((i) => i.id === selectedId) ?? null;

  const onSelect = useCallback((id: string | null) => setSelectedId(id), []);

  return (
    <div className="mapscreen" data-detail={selectedId ? "true" : undefined}>
      {/* Tapping a pin opens the thing itself, over the map. There is no
          list under the map any more: Home already answers "who is near me",
          and the map answers "where". */}
      {selected && (
        <div className="mapdetail">
          <DetailView item={selected} center={center} onBack={() => onSelect(null)} backLabel="Back to the map" />
        </div>
      )}
      <main className="mapmain">
        <MapView
          items={shown}
          center={HOME}
          selectedId={selectedId}
          viewerOptedIntoDating={settings.openToDating}
          wantLocation={wantLocation}
          onSelect={(id) => { setSelectedId(id); setPriv(false); }}
          onLocation={onLocation}
          selfPin={map.visible && me ? jitter("me", me.lng, me.lat, map.privacyBand) : null}
          preview={priv && me ? {
            lng: me.lng, lat: me.lat,
            reach: bandOf(map.privacyBand).max,
            // while you're visible your real public pin is already drawn, so no ghost needed
            pin: map.visible ? null : jitter("me", me.lng, me.lat, map.privacyBand),
          } : null}
        />

        <div className="mapctrls">
          <button
            className={`mapctrl${locStatus === "locating" ? " busy" : ""}`}
            onClick={requestLocation}
            title="Recenter on me"
            aria-label="Recenter on me"
          >
            <Icon name="recenter" size={20} stroke={1.8} />
          </button>
          <button
            className={`mapctrl${map.visible ? "" : " off"}`}
            onClick={() => map.setVisible(!map.visible)}
            aria-pressed={map.visible}
            title={map.visible ? "You're on the map. Tap to hide." : "You're hidden. Tap to appear."}
            aria-label={map.visible ? "Hide yourself on the map" : "Show yourself on the map"}
          >
            <Icon name={map.visible ? "eye" : "eye_off"} size={20} stroke={1.8} />
          </button>
          <button
            className={`mapctrl${map.privacyBand > 0 ? " on" : ""}`}
            onClick={() => setPriv((v) => !v)}
            aria-pressed={priv}
            title="Where your pin sits"
            aria-label="Where your pin sits"
          >
            <Icon name="radius" size={20} stroke={1.8} />
          </button>
        </div>

        {priv && (
          <PinPrivacy
            band={map.privacyBand}
            hasLocation={!!me}
            onChange={map.setPrivacyBand}
            onClose={() => setPriv(false)}
          />
        )}

        <div className="top">
          <div className="searchrow">
            <div className="brand"><Wordmark size={18} /></div>
            <div className="search">
              <Icon name="search" size={17} stroke={1.9} />
              <input value={q} onChange={(e) => { setQ(e.target.value); setSelectedId(null); }} placeholder="Search people, events, businesses…" aria-label="Search" />
              {q && <button className="clearq" aria-label="Clear search" onClick={() => setQ("")}>×</button>}
            </div>
          </div>
          {/* Your own face, not a gear. The You sheet is everything about
              you now, and the dot still says whether you are on the map. */}
          <button className="settingsbtn" aria-label="You" onClick={() => nav("/you")}>
            <Avatar name={map.name} photoUrl={map.photoUrl} size={30} />
            <i className={`dot${map.visible ? " on" : ""}`} title={map.visible ? "You're visible" : "You're hidden"} />
          </button>
          <div className="chips">
            <button className="filterbtn" onClick={() => setSheet(true)}>
              Filters{advCount > 0 && <span className="fbn">{advCount}</span>}
            </button>
            {FILTERS.map((f) => {
              const off = hiddenFromPeople && (f.id === "people" || f.id === "new");
              return <button key={f.id} className={`chip${filters.has(f.id) ? " on" : ""}`} disabled={off} title={off ? "Hidden from the map, so people are hidden from you" : undefined} onClick={() => toggle(f.id)}>{f.label}</button>;
            })}
          </div>
          {/* In the flow of the overlay rather than pinned at a fixed
              offset. It used to sit at a hardcoded 118px, which assumed
              nothing else was above it, so it drew straight over the hidden
              note whenever both had something to say. */}
          {locStatus !== "granted" && (
            <div className={`locbar ${locStatus}`}>
              {locStatus === "idle" && <><span>See what's near <b>you</b>, not the default spot.</span><button className="btn btn-primary btn-sm" onClick={requestLocation}>Use my location</button></>}
              {locStatus === "locating" && <span>Finding you…</span>}
              {locStatus === "denied" && <span>Location is off for this site. On iPhone: Settings → Safari → Location → Allow, then reload.</span>}
              {locStatus === "insecure" && <span>Location needs a secure page. On your phone, run the dev server with <b>npm run dev:https</b> and open the https address.</span>}
              {locStatus === "unsupported" && <span>This browser can't share location.</span>}
              {locStatus === "error" && <><span>Couldn't get a fix.</span><button className="btn btn-outline btn-sm" onClick={requestLocation}>Try again</button></>}
            </div>
          )}

          {hiddenFromPeople && (
            <p className="hiddennote">
              You're hidden, so people are hidden from you. Meals, events and businesses still work.
            </p>
          )}
        </div>

        {sheet && (
          <FilterSheet
            value={adv}
            regions={regions}
            dating={dating}
            resultCount={shown.length}
            onChange={setAdv}
            onClose={() => setSheet(false)}
          />
        )}

        {!settings.askedVisibility && (
          <div className="visprompt">
            <div className="t-card">Want kababayan nearby to see you on the map?</div>
            <p className="t-caption">Only your general area is ever shown — never your exact location. You can change this anytime in Settings.</p>
            <div className="row">
              <button className="btn btn-primary" onClick={() => map.setVisible(true)}>Yes, show me</button>
              <button className="btn btn-ghost" onClick={() => update({ askedVisibility: true })}>Not now</button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
