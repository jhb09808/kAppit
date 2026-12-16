import { useState } from "react";
import type { EventDraft } from "../lib/events";
import type { EventCategory } from "../lib/types";
import { useMapPrefs } from "../lib/profile";
import { bandOf } from "../lib/geo";
import { Icon } from "./Icon";
import "./FoodShareForm.css";

/**
 * One form for every kind of event. The fields are the same; only the words
 * change, because "What are you cooking?" and "What are you playing?" are the
 * same question and a separate component for each would be seven copies of one
 * bug.
 */

interface Copy {
  title: string;
  blurb: string;
  nameLabel: string;
  namePlaceholder: string;
  seatsLabel: string;
  submit: string;
  busy: string;
}

const COPY: Record<EventCategory, Copy> = {
  food_share: {
    title: "Share a meal", blurb: "A dish, a time, a few seats. That's it.",
    nameLabel: "What are you cooking?", namePlaceholder: "Sinigang na baboy",
    seatsLabel: "Seats at the table", submit: "Post the meal", busy: "Setting the table…",
  },
  birthday: {
    title: "Host a birthday", blurb: "Who it's for, when, and how many can come.",
    nameLabel: "Whose birthday?", namePlaceholder: "Lola's 80th",
    seatsLabel: "How many can come", submit: "Post it", busy: "Posting…",
  },
  karaoke: {
    title: "Karaoke night", blurb: "Somebody has to start. Might as well be you.",
    nameLabel: "What are you calling it?", namePlaceholder: "Videoke at ours",
    seatsLabel: "How many can come", submit: "Post it", busy: "Posting…",
  },
  sports: {
    title: "Get a game going", blurb: "A sport, a time, a place to meet.",
    nameLabel: "What are you playing?", namePlaceholder: "Pickup basketball",
    seatsLabel: "How many players", submit: "Post it", busy: "Posting…",
  },
  church: {
    title: "A church gathering", blurb: "Mass, a novena, Simbang Gabi.",
    nameLabel: "What's on?", namePlaceholder: "Simbang Gabi, night three",
    seatsLabel: "How many can come", submit: "Post it", busy: "Posting…",
  },
  outdoors: {
    title: "Something outdoors", blurb: "Beach, hike, park. Bring people along.",
    nameLabel: "What's the plan?", namePlaceholder: "Beach day at Coronado",
    seatsLabel: "How many can come", submit: "Post it", busy: "Posting…",
  },
  gathering: {
    title: "A get-together", blurb: "No occasion needed.",
    nameLabel: "What's the occasion?", namePlaceholder: "Merienda and chismis",
    seatsLabel: "How many can come", submit: "Post it", busy: "Posting…",
  },
};

const SEAT_MIN = 2;
const SEAT_MAX = 60;
/** A meal has a table, so it has a real ceiling. Everything else can be open. */
const foodMax = 12;

function defaultDay(): "today" | "tomorrow" {
  return new Date().getHours() >= 19 ? "tomorrow" : "today";
}

function toISO(day: "today" | "tomorrow", time: string): string {
  const [h, m] = time.split(":").map(Number);
  const d = new Date();
  if (day === "tomorrow") d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

interface Props {
  category: EventCategory;
  onCancel: () => void;
  /** Returns once the event exists, or throws with something worth showing. */
  onCreate: (draft: EventDraft) => Promise<void>;
}

export default function EventForm({ category, onCancel, onCreate }: Props) {
  const c = COPY[category];
  const food = category === "food_share";
  const { privacyBand } = useMapPrefs();

  const [name, setName] = useState("");
  const [feel, setFeel] = useState("");
  const [day, setDay] = useState<"today" | "tomorrow">(defaultDay());
  const [time, setTime] = useState("19:00");
  /** null means no limit, which a meal never is. */
  const [seats, setSeats] = useState<number | null>(food ? 4 : null);
  const [area, setArea] = useState("");
  /** A meal is usually at the host's home and the address goes to whoever is
      confirmed, so food defaults to approval and the rest default to open. */
  const [open, setOpen] = useState(!food);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const max = food ? foodMax : SEAT_MAX;
  const ready = name.trim().length > 0;

  const fewer = () => setSeats((s) => {
    if (s === null) return max;
    return s <= SEAT_MIN ? (food ? SEAT_MIN : null) : s - 1;
  });
  const more = () => setSeats((s) => (s === null ? SEAT_MIN : Math.min(max, s + 1)));

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      // No coordinates here on purpose: the server uses the host's own position
      // and jitters it, so the form has no location to get wrong.
      await onCreate({
        category,
        title: name.trim(),
        description: feel.trim() || null,
        startsAt: toISO(day, time),
        venue: area.trim() || null,
        seatsTotal: seats,
        openToEveryone: open,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not post it. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="sheetwrap" onClick={onCancel}>
      <form className="hostsheet fsform" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="grip"><i /></div>
        <h2 className="t-card">{c.title}</h2>
        <p className="t-caption">{c.blurb}</p>

        <label className="fsf">
          <span>{c.nameLabel}</span>
          <input value={name} onChange={(e) => setName(e.target.value)}
                 placeholder={c.namePlaceholder} maxLength={60} autoFocus />
        </label>

        <label className="fsf">
          <span>One line about it <i>optional</i></span>
          <input value={feel} onChange={(e) => setFeel(e.target.value)}
                 placeholder={food ? "Made way too much. Come eat, there's rice." : "Anything people should know."}
                 maxLength={120} />
        </label>

        <div className="fsrow">
          <label className="fsf">
            <span>When</span>
            <div className="fsseg">
              <button type="button" className={day === "today" ? "on" : ""} onClick={() => setDay("today")}>Today</button>
              <button type="button" className={day === "tomorrow" ? "on" : ""} onClick={() => setDay("tomorrow")}>Tomorrow</button>
            </div>
          </label>
          <label className="fsf fstime">
            <span>Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <label className="fsf">
          <span>{c.seatsLabel}</span>
          <div className="fsstep">
            <button type="button" aria-label="Fewer" onClick={fewer}>&minus;</button>
            <b>{seats === null ? "No limit" : seats}</b>
            <button type="button" aria-label="More" onClick={more}>+</button>
          </div>
        </label>

        <label className="fsf">
          {/* The offset is whatever band they chose, so the hint has to read it
              rather than repeat the 200-400 m default at someone on band 3. */}
          <span>Area <i>shown {bandOf(privacyBand).blurb.toLowerCase()}, never your address</i></span>
          <input value={area} onChange={(e) => setArea(e.target.value)}
                 placeholder="Near Plaza Blvd, National City" maxLength={60} />
        </label>

        <label className="fsf">
          <span>Who can take a seat</span>
          <div className="fsseg">
            <button type="button" className={open ? "on" : ""} onClick={() => setOpen(true)}>Anyone</button>
            <button type="button" className={!open ? "on" : ""} onClick={() => setOpen(false)}>I'll approve</button>
          </div>
          <p className="fshint">
            {open
              ? "Seats fill on the spot, and whoever takes one gets the address."
              : "People ask first. The address stays hidden until you say yes."}
          </p>
        </label>

        {error && <p className="fserror">{error}</p>}

        <div className="fsacts">
          <button type="button" className="btn btn-sm ghost" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-sakay btn-sm" disabled={!ready || busy}>
            {busy ? c.busy : <><Icon name="plus" size={15} stroke={2.4} />{c.submit}</>}
          </button>
        </div>
      </form>
    </div>
  );
}
