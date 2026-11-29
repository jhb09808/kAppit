import { useMemo, useState } from "react";
import type { MapItem } from "../lib/types";
import { milesBetween } from "../lib/geo";
import { BUSINESS_CATEGORY_LABEL, EVENT_CATEGORY_LABEL, GLYPH, Icon, PERSON_TYPE_LABEL } from "./Icon";
import { useNavigate } from "react-router-dom";
import { ME, closeSabitList, ensureDm, ensureEventThread, kapit, needsSabitDecision, openSabitList, sabit, sabitIsOpen, sabitPlace, sakay, useSocial } from "../lib/social";
import "./Handrail.css";

interface Props {
  items: MapItem[];
  center: [number, number];
  heading: string;
  selectedId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string | null) => void;
}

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

export default function Handrail({ items, center, heading, selectedId, open, onOpenChange, onSelect }: Props) {
  const [y0, setY0] = useState<number | null>(null);
  const nav = useNavigate();
  const social = useSocial();
  const c = { lng: center[0], lat: center[1] };
  const sorted = useMemo(() => [...items].sort((a, b) => milesBetween(a, c) - milesBetween(b, c)), [items, center]); // eslint-disable-line react-hooks/exhaustive-deps
  const selected = items.find((i) => i.id === selectedId) ?? null;

  const seats = selected?.kind === "event" && selected.data.seats_total != null ? { total: selected.data.seats_total, taken: selected.data.seats_taken } : null;
  const full = seats ? seats.taken >= seats.total : false;

  const thumb = (it: MapItem) => (
    <div className={`thumb ${thumbClass(it)}`} dangerouslySetInnerHTML={it.kind === "person" ? { __html: it.data.display_name.slice(0, 2).toUpperCase() } : { __html: `<svg viewBox="0 0 24 24">${glyph(it)}</svg>` }} />
  );

  return (
    <aside className={`handrail${open ? " open" : ""}${selected ? " detail" : ""}`}>
      <div className="grip" onClick={() => (selected ? onSelect(null) : onOpenChange(!open))}
        onTouchStart={(e) => setY0(e.touches[0].clientY)}
        onTouchEnd={(e) => { if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; if (dy < -30) onOpenChange(true); if (dy > 30) { onOpenChange(false); onSelect(null); } setY0(null); }}>
        <i />
      </div>
      <div className="phead" onClick={() => onOpenChange(!open)}>
        <h3>{heading}</h3>
        <span className="cnt">{items.length}</span>
        <Icon name="chevron" className="chev" size={18} />
      </div>

      <div className="pbody">
        {!selected && sorted.length === 0 && (
          <div className="empty">
            <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
            <p className="t-card">Nothing here right now</p>
            <p className="t-caption">Try a different search, or turn off a filter to widen the net.</p>
          </div>
        )}

        {!selected && sorted.length > 0 && (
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
        )}

        {selected && (
          <div className="detailview">
            <button className="back" onClick={() => onSelect(null)}>← See who's near you tonight</button>
            <div className="dhead">
              {thumb(selected)}
              <div>
                <h3 className="t-card">{title(selected)}</h3>
                <div className="t-caption">{subtitle(selected)} · {milesBetween(selected, c).toFixed(1)} mi</div>
              </div>
            </div>
            <p className="dbody">{selected.kind === "person" ? selected.data.bio : selected.data.description}</p>

            {selected.kind === "event" && selected.data.host && (
              <div className="hostrow">
                <div className="av">{selected.data.host.display_name.slice(0, 2).toUpperCase()}</div>
                <div className="hn">Konduktor: {selected.data.host.display_name}<small>{selected.data.host.is_verified ? "Verified · " : ""}{selected.data.host.region_ph}</small></div>
                {selected.data.host_id !== ME && <button
                  className="btn btn-outline btn-sm"
                  style={{ marginLeft: "auto" }}
                  onClick={() => {
                    const e = selected.data;
                    // a seat puts you in the event thread; without one it's a one-shot request
                    nav(`/chats/${social.seats[e.id] ? ensureEventThread(e.id) : ensureDm(e.host_id)}`);
                  }}
                >Message</button>}
              </div>
            )}
            {selected.kind === "business" && (
              <div className="hostrow">
                <div className="hn">{selected.data.address}<small>{selected.data.is_filipino_owned ? "Filipino-owned" : ""}</small></div>
              </div>
            )}
            {seats && (
              <div className="seats">{Array.from({ length: seats.total }, (_, k) => <i key={k} className={k < seats.taken ? "taken" : ""} />)}<span>{full ? "It's full" : `${seats.total - seats.taken} of ${seats.total} seats left`}</span></div>
            )}

            {selected.kind === "event" && (() => {
              const e = selected.data;
              const host = e.host?.display_name.split(" ")[0] ?? "the host";
              const seat = social.seats[e.id];
              if (seat === "sabit") return <button className="btn btn-outline btn-block" disabled>You're #{sabitPlace(e.id)} on the sabit list</button>;
              if (seat === "confirmed") return <button className="btn btn-outline btn-block" onClick={() => nav(`/chats/${ensureEventThread(e.id)}`)}>You're in — open the thread</button>;
              if (seat === "pending") return (
                <>
                  <button className="btn btn-sakay btn-block" disabled>Waiting for {host} to confirm</button>
                  <button className="btn btn-outline btn-block" onClick={() => nav(`/chats/${ensureEventThread(e.id)}`)}>Open the thread</button>
                </>
              );

              // the host's own view: they decide whether a queue forms behind a full table
              if (e.host_id === ME) {
                if (needsSabitDecision(e, social)) return (
                  <div className="sabitask">
                    <p className="t-caption">Your table is full. Open a sabit list so people can wait for a seat?</p>
                    <div className="sabitrow">
                      <button className="btn btn-host" onClick={() => openSabitList(e.id)}>Open the sabit list</button>
                      <button className="btn btn-ghost" onClick={() => closeSabitList(e.id)}>Not this time</button>
                    </div>
                  </div>
                );
                return <button className="btn btn-outline btn-block" onClick={() => nav(`/chats/${ensureEventThread(e.id)}`)}>You're hosting — open the thread</button>;
              }

              if (full) return sabitIsOpen(e, social)
                ? <button className="btn btn-outline btn-block" onClick={() => sabit(e.id)}>Join the sabit list</button>
                : <button className="btn btn-outline btn-block" disabled>This one's full</button>;
              return <button className="btn btn-sakay btn-block" onClick={() => nav(`/chats/${sakay(e.id)}`)}>Sakay na{seats ? ` — ${seats.total - seats.taken} seats left` : ""}</button>;
            })()}

            {selected.kind === "person" && (() => {
              const p = selected.data;
              const first = p.display_name.split(" ")[0];
              const k = social.kapits[p.id];
              if (k === "mutual") return <button className="btn btn-primary btn-block" onClick={() => nav(`/chats/${ensureDm(p.id)}`)}>Message {first}</button>;
              if (k === "sent") return <button className="btn btn-outline btn-block" disabled>Kapit sent, waiting on {first}</button>;
              return <button className="btn btn-primary btn-block" onClick={() => kapit(p.id)}>Kapit {first}</button>;
            })()}

            {selected.kind === "business" && (
              // a real link, not window.open: it survives an iOS home screen app, and it hands
              // navigation to the phone's own maps, which does it far better than we could
              <a
                className="btn btn-primary btn-block"
                target="_blank"
                rel="noopener noreferrer"
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                  selected.data.address ? `${selected.data.name}, ${selected.data.address}` : `${selected.lat},${selected.lng}`
                )}`}
              >Get directions</a>
            )}

            <p className="safety">{selected.kind === "person" ? "Only their general area is shown — never an exact location." : selected.kind === "event" ? <>Exact address is shared once the host confirms you. <b>Verified</b> hosts have ID on file.</> : "Public business — exact address shown."}</p>
          </div>
        )}
      </div>
    </aside>
  );
}
