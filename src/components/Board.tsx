import type { MapItem } from "../lib/types";
import { milesBetween } from "../lib/geo";
import { thumb, title, subtitle } from "./boardbits";
import DetailView from "./DetailView";
import "./Board.css";

/**
 * What is near you, under the map.
 *
 * This used to be a sheet you dragged up and down, with Near me, Tonight and
 * Chats as columns you swiped between. Three ways to navigate stacked into
 * one surface: a vertical drag for depth, a horizontal one for section, and a
 * tap that cycled. Nobody finds a gesture they were not told about, and a
 * panel that is usually a sliver of itself hides the thing the app is for.
 *
 * It is a plain panel now. Tonight and Chats are in the nav bar, where a
 * destination belongs.
 */

interface Props {
  items: MapItem[];
  /** What the server is doing, so an empty board can say why it is empty. */
  feed: "loading" | "ready" | "error";
  feedError?: string;
  center: [number, number];
  heading: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export { title, subtitle };

export default function Board({ items, feed, feedError, center, heading, selectedId, onSelect }: Props) {
  const c = { lng: center[0], lat: center[1] };
  const selected = items.find((i) => i.id === selectedId) ?? null;

  const sorted = [...items].sort((a, b) => milesBetween(a, c) - milesBetween(b, c));

  return (
    <aside className={`board${selected ? " detail" : ""}`}>
      <div className="pbody">
        {selected && <DetailView item={selected} center={center} onBack={() => onSelect(null)} backLabel="Back to the list" />}

        {!selected && (
          feed === "loading" ? (
            <div className="empty">
              <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
              <p className="t-card">Looking around…</p>
            </div>
          ) : feed === "error" ? (
            <div className="empty">
              <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
              <p className="t-card">Couldn't reach the server</p>
              <p className="t-caption">{feedError ?? "Check your connection and try again."}</p>
            </div>
          ) : sorted.length === 0 ? (
            <div className="empty">
              <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
              <p className="t-card">Nothing here right now</p>
              <p className="t-caption">Try a different search, or turn off a filter to widen the net.</p>
            </div>
          ) : (
            <>
              {heading && (
                <div className="bsec">{heading}<span className="bcount">{sorted.length}</span></div>
              )}
              <div className="list">
                {sorted.map((it) => (
                  <div key={it.id} className="row" onClick={() => onSelect(it.id)}>
                    {thumb(it)}
                    <div className="rinfo">
                      <div className="t">{title(it)}{it.kind === "event" && it.data.is_live && <span className="badge badge-live"><i />Live</span>}</div>
                      <div className="s">{subtitle(it)}</div>
                    </div>
                    <span className="dist">{milesBetween(it, c).toFixed(1)} mi</span>
                  </div>
                ))}
              </div>
            </>
          )
        )}
      </div>
    </aside>
  );
}
