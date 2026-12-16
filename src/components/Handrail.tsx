import { useState } from "react";
import type { MapItem } from "../lib/types";
import { milesBetween } from "../lib/geo";
import { isUnread, useSocial } from "../lib/social";
import { thumb, title, subtitle } from "./boardbits";
import DetailView from "./DetailView";
import TonightBoard from "./TonightBoard";
import ChatsBoard from "./ChatsBoard";
import "./Handrail.css";

/** How much of the sheet you can see. Drag the grip to change it. */
export type Detent = "peek" | "half" | "full";
/** Which column you are in. Tap or swipe the stops rail to change it. */
export type Stop = "near" | "tonight" | "chats";

const DETENTS: Detent[] = ["peek", "half", "full"];
const STOPS: [Stop, string][] = [["near", "Near me"], ["tonight", "Tonight"], ["chats", "Chats"]];

interface Props {
  items: MapItem[];
  /** What the server is doing, so an empty board can say why it is empty. */
  feed: "loading" | "ready" | "error";
  feedError?: string;
  center: [number, number];
  heading: string;
  selectedId: string | null;
  detent: Detent;
  stop: Stop;
  onDetentChange: (d: Detent) => void;
  onStopChange: (s: Stop) => void;
  onSelect: (id: string | null) => void;
}

export { title, subtitle };

export default function Handrail({ items, feed, feedError, center, heading, selectedId, detent, stop, onDetentChange, onStopChange, onSelect }: Props) {
  const [drag, setDrag] = useState<{ y: number; x: number } | null>(null);
  const social = useSocial();
  const c = { lng: center[0], lat: center[1] };
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const unread = social.threads.filter(isUnread).length;

  const sorted = [...items].sort((a, b) => milesBetween(a, c) - milesBetween(b, c));

  /** Dragging moves one detent at a time; tapping cycles and wraps back to rest. */
  const go = (next: Detent) => {
    if (next !== detent) onDetentChange(next);
    if (next === "peek") onSelect(null);
  };
  const step = (dir: 1 | -1) => {
    const i = DETENTS.indexOf(detent);
    go(DETENTS[Math.min(DETENTS.length - 1, Math.max(0, i + dir))]);
  };
  const cycle = () => go(DETENTS[(DETENTS.indexOf(detent) + 1) % DETENTS.length]);

  const swipeStop = (dir: 1 | -1) => {
    const i = STOPS.findIndex(([s]) => s === stop);
    const next = STOPS[Math.min(STOPS.length - 1, Math.max(0, i + dir))][0];
    if (next !== stop) { onStopChange(next); onSelect(null); }
  };

  return (
    <aside className={`handrail d-${detent}${selected ? " detail" : ""}`}>
      {/* vertical drag = depth, horizontal = which stop. the whole nav, in one surface. */}
      <div
        className="grip"
        onClick={() => (selected ? onSelect(null) : cycle())}
        onTouchStart={(e) => setDrag({ y: e.touches[0].clientY, x: e.touches[0].clientX })}
        onTouchEnd={(e) => {
          if (!drag) return;
          const dy = e.changedTouches[0].clientY - drag.y;
          const dx = e.changedTouches[0].clientX - drag.x;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) swipeStop(dx < 0 ? 1 : -1);
          else if (dy < -30) step(1);
          else if (dy > 30) step(-1);
          setDrag(null);
        }}
      >
        <i />
      </div>

      <div className="stops">
        {STOPS.map(([s, label]) => (
          <button
            key={s}
            className={`stop${stop === s ? " on" : ""}`}
            onClick={() => { onStopChange(s); onSelect(null); if (detent === "peek") onDetentChange("half"); }}
          >
            {label}
            {s === "chats" && unread > 0 && <i className="sdot" />}
          </button>
        ))}
        {stop === "near" && <span className="cnt">{items.length}</span>}
      </div>

      <div className="pbody">
        {selected && <DetailView item={selected} center={center} onBack={() => onSelect(null)} />}

        {!selected && stop === "near" && (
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
              <div className="bsec">{heading}</div>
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

        {!selected && stop === "tonight" && <TonightBoard items={items} onSelect={(id) => { onSelect(id); onDetentChange("full"); }} />}
        {!selected && stop === "chats" && <ChatsBoard />}
      </div>
    </aside>
  );
}
