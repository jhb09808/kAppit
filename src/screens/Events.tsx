import { useMemo, useState } from "react";
import { EVENT_CATEGORY_LABEL, Icon } from "../components/Icon";
import EventForm from "../components/EventForm";
import SearchBar from "../components/SearchBar";
import { HOME, events as seedEvents } from "../lib/seed";
import { useFeed } from "../lib/data";
import { createEvent, type EventDraft } from "../lib/events";
import { hasBackend } from "../lib/supabase";
import type { MapItem } from "../lib/types";
import type { Event, EventCategory } from "../lib/types";
import "./Events.css";

const CATS: (EventCategory | "all")[] = ["all", "food_share", "birthday", "karaoke", "sports", "church", "outdoors", "gathering"];
const when = (iso: string) => `${new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;

export default function Events() {
  const [cat, setCat] = useState<EventCategory | "all">("all");
  const [sheet, setSheet] = useState<"pick" | EventCategory | null>(null);
  const feed = useFeed();
  const [q, setQ] = useState("");
  const [local, setLocal] = useState<Event[]>([]);

  /** Live events when there is a backend; the seed plus anything hosted this session otherwise. */
  const all = useMemo<Event[]>(
    () => hasBackend
      ? feed.items.flatMap((it: MapItem) => (it.kind === "event" ? [it.data] : []))
      : [...local, ...seedEvents],
    [feed.items, local],
  );

  const list = useMemo(
    () => all
      .filter((e) => cat === "all" || e.category === cat)
      // Title, host, venue and the written description: the four things
      // somebody would actually half-remember about a meal they saw.
      .filter((e) => {
        const needle = q.trim().toLowerCase();
        if (!needle) return true;
        return [e.title, e.description, e.venue, e.host?.display_name]
          .filter(Boolean).join(" ").toLowerCase().includes(needle);
      })
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    [cat, all, q],
  );

  const create = async (draft: EventDraft) => {
    if (hasBackend) {
      // Throws on refusal; the form catches it and shows the server's message.
      await createEvent(draft);
      feed.refresh();
      setSheet(null);
      setCat(draft.category);
      return;
    }
    setLocal((prev) => [{
      id: `fs${Date.now()}`, host_id: "p4", category: draft.category, title: draft.title,
      description: draft.description ?? null, starts_at: draft.startsAt, venue: draft.venue ?? null,
      open_to_everyone: draft.openToEveryone ?? true, seats_total: draft.seatsTotal ?? null,
      seats_taken: 0, sabit_open: false,
      is_live: new Date(draft.startsAt).toDateString() === new Date().toDateString(),
      approx_lng: HOME[0], approx_lat: HOME[1],
    }, ...prev]);
    setSheet(null);
    setCat(draft.category);
  };

  return (
    <div className="events">
      <header className="ehead">
        <h1 className="t-title">Events</h1>
        <button className="btn btn-host btn-sm" onClick={() => setSheet("pick")}>
          <Icon name="plus" size={16} stroke={2.4} />Host
        </button>
      </header>

      <div className="esearch">
        <SearchBar value={q} onChange={setQ} placeholder="Search events" />
      </div>

      <div className="chips cats">
        {CATS.map((c) => (
          <button key={c} className={`chip${cat === c ? " on" : ""}`} onClick={() => setCat(c)}>
            {c === "all" ? "All" : EVENT_CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      <div className="elist">
        {q.trim() && list.length === 0 && (
          <p className="srchnone">No events match &ldquo;{q.trim()}&rdquo;.</p>
        )}
        {list.map((e) => {
          const food = e.category === "food_share";
          const seats = e.seats_total != null ? `${e.seats_total - e.seats_taken} of ${e.seats_total} seats left` : `${e.seats_taken} going`;
          return (
            <article key={e.id} className="ecard">
              <div className={`ebn ${food ? "food" : ""}`}>
                <span className="ecat"><Icon name={e.category} size={13} />{EVENT_CATEGORY_LABEL[e.category]}</span>
                {e.is_live && <span className="badge badge-live"><i />Live</span>}
              </div>
              <div className="ebd">
                <div className="t-card">{e.title}</div>
                <div className="t-caption">{when(e.starts_at)}{e.venue ? ` · ${e.venue}` : ""}</div>
                <p className="edesc">{e.description}</p>
                <div className="efoot">
                  <span className="eseats">{seats}</span>
                  <button className={`btn btn-sm ${food ? "btn-sakay" : "btn-primary"}`}>Sakay na</button>
                </div>
                <div className="ehost">Konduktor · {e.host?.display_name ?? "A kababayan"}</div>
              </div>
            </article>
          );
        })}
        {!list.length && <div className="empty"><div className="t-card">Quiet in this category.</div><p className="t-caption">Be the first — host one.</p></div>}
      </div>

      {sheet === "pick" && (
        <div className="sheetwrap" onClick={() => setSheet(null)}>
          <div className="hostsheet" onClick={(e) => e.stopPropagation()}>
            <div className="grip"><i /></div>
            <h2 className="t-card">What are you hosting?</h2>
            <p className="t-caption">Food share is the quick one — a dish, a time, a few seats.</p>
            <div className="hostgrid">
              {(["food_share", "birthday", "karaoke", "sports", "church", "outdoors", "gathering"] as EventCategory[]).map((c) => (
                <button
                  key={c}
                  className={`hostopt${c === "food_share" ? " food" : ""}`}
                  onClick={() => setSheet(c)}
                >
                  <Icon name={c} size={22} stroke={1.8} /><span>{EVENT_CATEGORY_LABEL[c]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {sheet && sheet !== "pick" && <EventForm category={sheet} onCancel={() => setSheet(null)} onCreate={create} />}
    </div>
  );
}
