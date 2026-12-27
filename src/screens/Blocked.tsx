import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "../lib/settings";
import { unblockPerson, useBlocks } from "../lib/safety";
import { people } from "../lib/seed";
import "./Settings.css";

/**
 * Short list, rarely opened, but it has to be honest: who you blocked, and one
 * tap to undo it. Unblocking does not restore the kapit or the seat that blocking
 * tore down — those were real actions, and they stay undone.
 */
export default function Blocked() {
  const nav = useNavigate();
  const { settings, update } = useSettings();
  const blocks = useBlocks();
  const [error, setError] = useState<string | null>(null);

  // blocked_people reads profiles past the block filter on purpose: everywhere
  // else a blocked person is invisible, and a list of ids is not a list you can
  // undo a mistake from.
  const blocked = blocks.live
    ? blocks.people.map((b) => ({
        id: b.person_id,
        display_name: b.display_name ?? "A kababayan",
        region_ph: b.region_ph,
      }))
    : people.filter((p) => settings.blocked.includes(p.id));

  const unblock = async (id: string) => {
    setError(null);
    if (!blocks.live) { update({ blocked: settings.blocked.filter((b) => b !== id) }); return; }
    try { await unblockPerson(id); blocks.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "That didn't go through."); }
  };

  return (
    <div className="settings">
      {/* One way out, not two. This had a Back to map above a Back to You,
          stacked in the corner. You is where this screen is reached from, and
          You has its own way back to the map. */}
      <header className="shead">
        <button className="back" onClick={() => nav("/you")}>← You</button>
        <h1 className="t-title">Blocked people</h1>
      </header>

      {error && <p className="t-caption blocknote" role="alert">{error}</p>}

      {blocked.length === 0 ? (
        <div className="empty">
          <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
          <p className="t-card">Nobody blocked</p>
          <p className="t-caption">You can block anyone from the ··· menu on their profile, an event, or a chat.</p>
        </div>
      ) : (
        <section>
          <div className="t-label">{blocked.length} blocked</div>
          {blocked.map((p) => (
            <div className="srow" key={p.id}>
              <div>
                <div className="sl">{p.display_name}</div>
                <div className="sh">{p.region_ph ?? "Unknown province"} · hidden from your map, boards and chats</div>
              </div>
              <div className="sr">
                <button className="btn btn-outline btn-sm" onClick={() => unblock(p.id)}>Unblock</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <p className="t-caption blocknote">
        Blocking is silent. They're never told, and nothing you do here reaches them.
        Unblocking does not bring back the kapit, the seat or the thread that blocking
        tore down.
      </p>
    </div>
  );
}
