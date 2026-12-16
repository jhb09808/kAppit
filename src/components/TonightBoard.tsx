import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { Event, MapItem } from "../lib/types";
import { sabitIsOpen, useSocial } from "../lib/social";
import { clockOf } from "./boardbits";

/**
 * The Tonight stop. The spine here is the clock, not a category: this is the
 * question people actually open the app with.
 */
export default function TonightBoard({ items, onSelect }: { items: MapItem[]; onSelect: (id: string) => void }) {
  const social = useSocial();

  const events = useMemo(() => {
    const week = Date.now() + 7 * 86_400_000;
    return items
      .filter((it): it is Extract<MapItem, { kind: "event" }> => it.kind === "event")
      .filter((it) => new Date(it.data.starts_at).getTime() < week)
      .sort((a, b) => +new Date(a.data.starts_at) - +new Date(b.data.starts_at));
  }, [items]);

  const seatsLine = (e: Event) => {
    if (e.seats_total == null) return `${e.seats_taken} going`;
    const left = e.seats_total - e.seats_taken;
    if (left > 0) return `${left} of ${e.seats_total} seats`;
    return sabitIsOpen(e, social) ? "Full · sabit list open" : "Full";
  };

  const nav = useNavigate();

  /** Tonight, Tomorrow, then weekday names. The rail needs a break where the day turns over. */
  const dayLabel = (iso: string) => {
    const d = new Date(iso), now = new Date();
    const at = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((at(d) - at(now)) / 86_400_000);
    if (days <= 0) return "Tonight";
    if (days === 1) return "Tomorrow";
    return d.toLocaleDateString(undefined, { weekday: "long" });
  };

  if (events.length === 0) {
    return (
      <div className="empty">
        <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
        <p className="t-card">Nothing on yet</p>
        <p className="t-caption">Be the one who sets a table. It takes a minute.</p>
        {/* The whole point of this screen is the invitation, so the way to accept
            it cannot live only in the branch where somebody already has. */}
        <button className="settable" onClick={() => nav("/events")}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
          Set a table
        </button>
      </div>
    );
  }

  return (
    <div className="timerail">
      {events.map((it, i) => {
        const label = dayLabel(it.data.starts_at);
        const isNewDay = i === 0 || label !== dayLabel(events[i - 1].data.starts_at);
        return (
      <div key={it.id}>
        {isNewDay && <div className="tday">{label}</div>}
        <button className="trow" onClick={() => onSelect(it.id)}>
          <span className={`tclock${it.data.is_live ? " live" : ""}`}>{clockOf(it.data.starts_at)}</span>
          <span className={`tdot ${it.data.category === "food_share" ? "food" : "event"}`} />
          <span className="tinfo">
            <span className="tt">{it.data.title}</span>
            <span className="ts">{it.data.host?.display_name ?? "Someone"} · {seatsLine(it.data)}</span>
          </span>
        </button>
      </div>
        );
      })}
      <button className="settable" onClick={() => nav("/events")}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        Set a table
      </button>
    </div>
  );
}
