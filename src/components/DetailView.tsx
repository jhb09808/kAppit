import { useNavigate } from "react-router-dom";
import type { MapItem } from "../lib/types";
import { milesBetween } from "../lib/geo";
import {
  ME, closeSabitList, ensureDm, ensureEventThread, kapit, needsSabitDecision,
  openSabitList, sabit, sabitIsOpen, sabitPlace, sakay, useSocial,
} from "../lib/social";
import { useGate } from "../lib/auth";
import { blockTarget } from "../lib/safety";
import SafetyMenu from "./SafetyMenu";
import { thumb, title, subtitle } from "./boardbits";

/** One thing, opened. Lifted out of Handrail unchanged so the sheet shell stays readable. */
export default function DetailView({ item, center, onBack }: { item: MapItem; center: [number, number]; onBack: () => void }) {
  const nav = useNavigate();
  const gate = useGate();
  const social = useSocial();
  const c = { lng: center[0], lat: center[1] };

  const seats = item.kind === "event" && item.data.seats_total != null
    ? { total: item.data.seats_total, taken: item.data.seats_taken } : null;
  const full = seats ? seats.taken >= seats.total : false;

  return (
    <div className="detailview">
      <button className="back" onClick={onBack}>← Back to the board</button>
      <div className="dhead">
        {thumb(item)}
        <div className="dtitles">
          <h3 className="t-card">{title(item)}</h3>
          <div className="t-caption">{subtitle(item)} · {milesBetween(item, c).toFixed(1)} mi</div>
        </div>
        <SafetyMenu
          kind={item.kind}
          subjectId={item.data.id}
          person={blockTarget(item)}
          label={title(item)}
        />
      </div>
      <p className="dbody">{item.kind === "person" ? item.data.bio : item.data.description}</p>

      {item.kind === "event" && item.data.host && (
        <div className="hostrow">
          <div className="av">{item.data.host.display_name.slice(0, 2).toUpperCase()}</div>
          <div className="hn">Konduktor: {item.data.host.display_name}<small>{item.data.host.is_verified ? "Verified · " : ""}{item.data.host.region_ph}</small></div>
          {item.data.host_id !== ME && <button
            className="btn btn-outline btn-sm"
            style={{ marginLeft: "auto" }}
            onClick={() => gate(() => {
              const e = item.data;
              // a seat puts you in the event thread; without one it's a one-shot request
              nav(`/chats/${social.seats[e.id] ? ensureEventThread(e.id) : ensureDm(e.host_id)}`);
            })}
          >Message</button>}
        </div>
      )}
      {item.kind === "business" && (
        <div className="hostrow">
          <div className="hn">{item.data.address}<small>{item.data.is_filipino_owned ? "Filipino-owned" : ""}</small></div>
        </div>
      )}
      {seats && (
        <div className="seats">{Array.from({ length: seats.total }, (_, k) => <i key={k} className={k < seats.taken ? "taken" : ""} />)}<span>{full ? "It's full" : `${seats.total - seats.taken} of ${seats.total} seats left`}</span></div>
      )}

      {item.kind === "event" && (() => {
        const e = item.data;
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
          ? <button className="btn btn-outline btn-block" onClick={() => gate(() => sabit(e.id))}>Join the sabit list</button>
          : <button className="btn btn-outline btn-block" disabled>This one's full</button>;
        return <button className="btn btn-sakay btn-block" onClick={() => gate(() => nav(`/chats/${sakay(e.id)}`))}>Sakay na{seats ? ` — ${seats.total - seats.taken} seats left` : ""}</button>;
      })()}

      {item.kind === "person" && (() => {
        const p = item.data;
        const first = p.display_name.split(" ")[0];
        const k = social.kapits[p.id];
        if (k === "mutual") return <button className="btn btn-primary btn-block" onClick={() => gate(() => nav(`/chats/${ensureDm(p.id)}`))}>Message {first}</button>;
        if (k === "sent") return <button className="btn btn-outline btn-block" disabled>Kapit sent, waiting on {first}</button>;
        return <button className="btn btn-primary btn-block" onClick={() => gate(() => kapit(p.id))}>Kapit {first}</button>;
      })()}

      {item.kind === "business" && (
        // a real link, not window.open: it survives an iOS home screen app, and it hands
        // navigation to the phone's own maps, which does it far better than we could
        <a
          className="btn btn-primary btn-block"
          target="_blank"
          rel="noopener noreferrer"
          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
            item.data.address ? `${item.data.name}, ${item.data.address}` : `${item.lat},${item.lng}`
          )}`}
        >Get directions</a>
      )}

      <p className="safety">{item.kind === "person" ? "Only their general area is shown — never an exact location." : item.kind === "event" ? <>Exact address is shared once the host confirms you. <b>Verified</b> hosts have ID on file.</> : "Public business — exact address shown."}</p>
    </div>
  );
}
