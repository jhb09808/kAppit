import { useState } from "react";
import { jitter } from "../lib/geo";
import { HOME } from "../lib/seed";
import type { Event } from "../lib/types";
import { Icon } from "./Icon";
import "./FoodShareForm.css";

const SEAT_MIN = 2;
const SEAT_MAX = 12;

/** Default to 7pm tonight, or tomorrow if that's already gone. */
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
  onCancel: () => void;
  onCreate: (event: Event) => void;
}

export default function FoodShareForm({ onCancel, onCreate }: Props) {
  const [dish, setDish] = useState("");
  const [feel, setFeel] = useState("");
  const [day, setDay] = useState<"today" | "tomorrow">(defaultDay());
  const [time, setTime] = useState("19:00");
  const [seats, setSeats] = useState(4);
  const [area, setArea] = useState("");

  const ready = dish.trim().length > 0;

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!ready) return;
    const id = `fs${Date.now()}`;
    // Same jitter the server applies: the table is never shown where it actually is.
    const at = jitter(id, HOME[0], HOME[1]);
    onCreate({
      id,
      host_id: "p4",
      category: "food_share",
      title: dish.trim(),
      description: feel.trim() || null,
      starts_at: toISO(day, time),
      venue: area.trim() || null,
      open_to_everyone: true,
      seats_total: seats,
      seats_taken: 0,
      sabit_open: false, is_live: day === "today",
      approx_lng: at.lng,
      approx_lat: at.lat,
    });
  };

  return (
    <div className="sheetwrap" onClick={onCancel}>
      <form className="hostsheet fsform" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="grip"><i /></div>
        <h2 className="t-card">Share a meal</h2>
        <p className="t-caption">A dish, a time, a few seats. That's it.</p>

        <label className="fsf">
          <span>What are you cooking?</span>
          <input value={dish} onChange={(e) => setDish(e.target.value)}
                 placeholder="Sinigang na baboy" maxLength={60} autoFocus />
        </label>

        <label className="fsf">
          <span>One line about it <i>optional</i></span>
          <input value={feel} onChange={(e) => setFeel(e.target.value)}
                 placeholder="Made way too much. Come eat, there's rice." maxLength={120} />
        </label>

        <div className="fsrow">
          <label className="fsf">
            <span>When</span>
            <div className="fsseg">
              <button type="button" className={day === "today" ? "on" : ""}
                      onClick={() => setDay("today")}>Today</button>
              <button type="button" className={day === "tomorrow" ? "on" : ""}
                      onClick={() => setDay("tomorrow")}>Tomorrow</button>
            </div>
          </label>
          <label className="fsf fstime">
            <span>Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <label className="fsf">
          <span>Seats at the table</span>
          <div className="fsstep">
            <button type="button" aria-label="Fewer seats"
                    onClick={() => setSeats((s) => Math.max(SEAT_MIN, s - 1))}>&minus;</button>
            <b>{seats}</b>
            <button type="button" aria-label="More seats"
                    onClick={() => setSeats((s) => Math.min(SEAT_MAX, s + 1))}>+</button>
          </div>
        </label>

        <label className="fsf">
          <span>Area <i>shown 200&ndash;400 m off, never your address</i></span>
          <input value={area} onChange={(e) => setArea(e.target.value)}
                 placeholder="Near Plaza Blvd, National City" maxLength={60} />
        </label>

        <div className="fsacts">
          <button type="button" className="btn btn-sm ghost" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-sakay btn-sm" disabled={!ready}>
            <Icon name="plus" size={15} stroke={2.4} />Post the meal
          </button>
        </div>
      </form>
    </div>
  );
}
