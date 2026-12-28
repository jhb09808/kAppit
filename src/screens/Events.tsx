import { useMemo, useState } from "react";
import { EVENT_CATEGORY_LABEL, Icon } from "../components/Icon";
import EventForm from "../components/EventForm";
import SearchBar from "../components/SearchBar";
import { HOME, events as seedEvents } from "../lib/seed";
import { useFeed } from "../lib/data";
import { useMySeats } from "../lib/seats";
import { ME, useSocial } from "../lib/social";
import { useUserId } from "../lib/auth";
import { createEvent, type EventDraft } from "../lib/events";
import { hasBackend } from "../lib/supabase";
import type { MapItem } from "../lib/types";
import type { Event, EventCategory } from "../lib/types";
import "./Events.css";

const CATS: (EventCategory | "all")[] = ["all", "food_share", "birthday", "karaoke", "sports", "church", "outdoors", "gathering"];

/** The screen is the events near you. Your own are a drawer off the header,
 *  because they are a different question asked occasionally rather than a
 *  filter on the thing you came to browse. */
type Scope = "all" | "mine";
const when = (iso: string) => `${new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;

export default function Events() {
  const [cat, setCat] = useState<EventCategory | "all">("all");
  const [sheet, setSheet] = useState<"pick" | EventCategory | null>(null);
  const feed = useFeed();
  const [q, setQ] = useState("");
  const [local, setLocal] = useState<Event[]>([]);
  const [scope, setScope] = useState<Scope>("all");
  const uid = useUserId();
  const mySeats = useMySeats();
  const social = useSocial();

  // Without a database the host is the demo user and the seats are the ones
  // the device store kept, so both scopes still answer with something real.
  const me = uid ?? ME;
  const seatHeld = (id: string) => {
    // Any seat at all, asked for or held. A waitlist place is still a reason
    // to find the event again, and a pending request is the one you most want
    // to check on.
    const s = mySeats.live ? mySeats.seats[id] : social.seats[id];
    return s === "confirmed" || s === "sabit" || s === "pending";
  };

  /** Live events when there is a backend; the seed plus anything hosted this session otherwise. */
  const all = useMemo<Event[]>(
    () => hasBackend
      ? feed.items.flatMap((it: MapItem) => (it.kind === "event" ? [it.data] : []))
      : [...local, ...seedEvents],
    [feed.items, local],
  );

  // Near you: the category filter and the search, as before.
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

  // Yours: hosted and attended, each with the ones still coming first and the
  // ones already past after them, dimmed. A past event is not clutter, it is
  // the only record you have that it happened.
  const now = Date.now();
  const byDate = (xs: Event[]) => {
    const ahead = xs.filter((e) => new Date(e.starts_at).getTime() >= now)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const gone = xs.filter((e) => new Date(e.starts_at).getTime() < now)
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    return { ahead, gone };
  };
  const hosted = useMemo(() => byDate(all.filter((e) => e.host_id === me)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, me]);
  const attended = useMemo(() => byDate(all.filter((e) => e.host_id !== me && seatHeld(e.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, me, mySeats.seats, mySeats.live, social.seats]);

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

  const card = (e: Event, gone = false) => {
    const food = e.category === "food_share";
    const seats = e.seats_total != null
      ? `${e.seats_total - e.seats_taken} of ${e.seats_total} seats left`
      : `${e.seats_taken} going`;
    const mine = e.host_id === me;
    return (
      <article key={e.id} className={gone ? "ecard gone" : "ecard"}>
        <div className={`ebn ${food ? "food" : ""}`}>
          <span className="ecat"><Icon name={e.category} size={13} />{EVENT_CATEGORY_LABEL[e.category]}</span>
          {e.is_live && <span className="badge badge-live"><i />Live</span>}
          {/* Only on the mixed list. Under You're hosting every row is yours,
              and a badge on all of them says nothing. */}
          {scope === "all" && mine && <span className="badge eyours">Yours</span>}
        </div>
        <div className="ebd">
          <div className="t-card">{e.title}</div>
          <div className="t-caption">{when(e.starts_at)}{e.venue ? ` · ${e.venue}` : ""}</div>
          <p className="edesc">{e.description}</p>
          <div className="efoot">
            <span className="eseats">{gone ? `${e.seats_taken} came` : seats}</span>
            {!gone && !mine && (
              <button className={`btn btn-sm ${food ? "btn-sakay" : "btn-primary"}`}>Sakay na</button>
            )}
          </div>
          <div className="ehost">Konduktor · {mine ? "You" : e.host?.display_name ?? "A kababayan"}</div>
        </div>
      </article>
    );
  };

  return (
    <div className="events">
      <header className="ehead">
        <h1 className="t-title">Events</h1>
        <div className="eacts">
          <button className={`btn btn-outline btn-sm${scope === "mine" ? " on" : ""}`}
                  aria-pressed={scope === "mine"}
                  onClick={() => setScope(scope === "mine" ? "all" : "mine")}>
            My events
          </button>
          <button className="btn btn-host btn-sm" onClick={() => setSheet("pick")}>
            <Icon name="plus" size={16} stroke={2.4} />Host
          </button>
        </div>
      </header>

      {/* Both belong to the list of events near you. Your own are a short
          list you read rather than search. */}
      {scope === "all" && (
        <>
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
        </>
      )}

      {scope === "mine" ? (
        <div className="elist">
          <div className="epast">Events hosted</div>
          {hosted.ahead.length + hosted.gone.length === 0 ? (
            <p className="srchnone">You haven&rsquo;t hosted anything yet.</p>
          ) : (
            <>
              {hosted.ahead.map((e) => card(e))}
              {hosted.gone.map((e) => card(e, true))}
            </>
          )}

          <div className="epast">Events attended</div>
          {attended.ahead.length + attended.gone.length === 0 ? (
            <p className="srchnone">No seats yet. Take one and it shows up here.</p>
          ) : (
            <>
              {attended.ahead.map((e) => card(e))}
              {attended.gone.map((e) => card(e, true))}
            </>
          )}
        </div>
      ) : (
        <div className="elist">
          {q.trim() && list.length === 0 && (
            <p className="srchnone">No events match &ldquo;{q.trim()}&rdquo;.</p>
          )}
          {list.map((e) => card(e))}
          {!list.length && !q.trim() && (
            <div className="empty">
              <div className="t-card">Quiet in this category.</div>
              <p className="t-caption">Be the first, host one.</p>
            </div>
          )}
        </div>
      )}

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
