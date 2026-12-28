import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import type { MapItem } from "../lib/types";
import { milesBetween } from "../lib/geo";
import {
  ME, closeSabitList, ensureDm, ensureEventThread, kapit, needsSabitDecision,
  openSabitList, sabit, sabitIsOpen, sabitPlace, sakay, useSocial,
} from "../lib/social";
import { useGate, useUserId } from "../lib/auth";
import { decideSeat, setSabitOpen, takeSeat, useMySeats, useSeatRequests } from "../lib/seats";
import { decideKapit, sendKapit, useKapits } from "../lib/kapits";
import { openDm, openEventThread } from "../lib/messages";
import { hasBackend } from "../lib/supabase";
import { blockTarget } from "../lib/safety";
import PersonCard from "./PersonCard";
import "./DetailView.css";
import SafetyMenu from "./SafetyMenu";
import { thumb, title, subtitle } from "./boardbits";

/** One thing, opened. Lives inside the board, in place of the list. */
// The caller says where back goes, because this view is opened from two
// places now: the list on Home and, over the map, a tapped pin.
export default function DetailView({ item, center, onBack, backLabel = "Back" }: { item: MapItem; center: [number, number]; onBack: () => void; backLabel?: string }) {
  const nav = useNavigate();
  const gate = useGate();
  const uid = useUserId();
  const mine = useMySeats();
  const asks = useSeatRequests();
  const [seatError, setSeatError] = useState<string | null>(null);
  const kap = useKapits();
  const [kapitError, setKapitError] = useState<string | null>(null);
  const [kapitBusy, setKapitBusy] = useState(false);
  /** Optimistic echo of the event's sabit_open. The feed is refetched on its own
      schedule, so without this the host taps "Open the sabit list" and the
      question sits there unanswered until something else reloads the event. */
  const [sabitEcho, setSabitEcho] = useState<boolean | null>(null);
  const social = useSocial();
  const c = { lng: center[0], lat: center[1] };

  /** Run something that can fail, show why if it does, and keep the button quiet
      while it is in flight. Shared by the kapit buttons and the thread ones. */
  const run = async (fn: () => Promise<unknown>) => {
    setKapitBusy(true);
    setKapitError(null);
    try { await fn(); kap.refresh(); }
    catch (e) { setKapitError(e instanceof Error ? e.message : "That didn't go through."); }
    finally { setKapitBusy(false); }
  };

  const seats = item.kind === "event" && item.data.seats_total != null
    ? { total: item.data.seats_total, taken: item.data.seats_taken } : null;
  const full = seats ? seats.taken >= seats.total : false;

  /**
   * The kapit control, or the message button once you are kapits.
   *
   * It renders on the card's panel rather than down here, under where the
   * person is from, because that pair is the decision a stranger is making.
   * Below the bio it fell off a phone screen whenever the bio ran long, which
   * is the one place this button must never be.
   */
  const personAction = () => {
    if (item.kind !== "person") return null;
        const p = item.data;
        const first = p.display_name.split(" ")[0];

        // Without a backend the kapit is still the device-local one: one-sided,
        // no request to answer. Everything below the fallback is the real thing.
        if (!kap.live) {
          const k = social.kapits[p.id];
          if (k === "mutual") return <button className="btn btn-primary btn-block" onClick={() => gate(() => nav(`/chats/${ensureDm(p.id)}`))}>Message {first}</button>;
          if (k === "sent") return <button className="btn btn-outline btn-block" disabled>Kapit sent, waiting on {first}</button>;
          return <button className="btn btn-primary btn-block" onClick={() => gate(() => kapit(p.id))}>Kapit {first}</button>;
        }

        const tie = kap.ties[p.id];

        return (
          <>
            {kapitError && <p className="seaterror">{kapitError}</p>}

            {tie?.status === "accepted" ? (
              <button
                className="btn btn-primary btn-block"
                disabled={kapitBusy}
                onClick={() => run(async () => nav(`/chats/${await openDm(p.id)}`))}
              >Message {first}</button>
            ) : tie?.direction === "in" ? (
              // They asked first. Answering here is the same call the Chats list makes.
              <div className="kapitask">
                <p className="t-caption">{first} wants to kapit you.</p>
                <div className="kapitrow">
                  <button className="btn btn-primary" disabled={kapitBusy} onClick={() => run(() => decideKapit(p.id, true))}>Kapit back</button>
                  <button className="btn btn-ghost" disabled={kapitBusy} onClick={() => run(() => decideKapit(p.id, false))}>Not now</button>
                </div>
              </div>
            ) : tie ? (
              <button className="btn btn-outline btn-block" disabled>Kapit sent, waiting on {first}</button>
            ) : (
              <button className="btn btn-primary btn-block" disabled={kapitBusy} onClick={() => gate(() => run(() => sendKapit(p.id)))}>Kapit {first}</button>
            )}
          </>
        );
  };

  return (
    <div className={item.kind === "person" ? "detailview bleed" : "detailview"}>
      {item.kind === "person" ? (
        <>
          {/* Close, not back: this covers the map rather than replacing it. */}
          <button className="dclose" aria-label="Close" onClick={onBack}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          {/* No header row on a person card, so the safety menu floats over
              the photos instead of sitting in one. */}
          <div className="dfloatmenu">
            <SafetyMenu
              kind={item.kind}
              subjectId={item.data.id}
              person={blockTarget(item)}
              label={title(item)}
            />
          </div>
          <PersonCard person={item.data} miles={milesBetween(item, c)} action={personAction()} />
        </>
      ) : (
        <>
          <button className="back" onClick={onBack}>← {backLabel}</button>
          <div className="dhead">
            {thumb(item)}
            <div className="dtitles">
              <h3 className="t-card">{title(item)}</h3>
              <div className="t-caption">
                {subtitle(item)} · <span className="dmi">{milesBetween(item, c).toFixed(1)} mi</span>
              </div>
            </div>
            <SafetyMenu
              kind={item.kind}
              subjectId={item.data.id}
              person={blockTarget(item)}
              label={title(item)}
            />
          </div>
          <p className="dbody">{item.data.description}</p>
        </>
      )}

      {item.kind === "event" && item.data.host && (
        <div className="hostrow">
          <Avatar name={item.data.host.display_name} photoUrl={item.data.host.photo_url} size={40} className="av" />
          <div className="hn">Konduktor: {item.data.host.display_name}<small>{item.data.host.is_verified ? "Verified · " : ""}{item.data.host.region_ph}</small></div>
          {item.data.host_id !== ME && <button
            className="btn btn-outline btn-sm"
            style={{ marginLeft: "auto" }}
            onClick={() => gate(() => run(async () => {
              const e = item.data;
              // a seat puts you in the event thread; without one it's a one-shot
              // request, which the server caps at a single message
              if (!hasBackend || !uid) {
                nav(`/chats/${social.seats[e.id] ? ensureEventThread(e.id) : ensureDm(e.host_id)}`);
                return;
              }
              nav(`/chats/${mine.seats[e.id] === "confirmed" ? await openEventThread(e.id) : await openDm(e.host_id)}`);
            }))}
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
        /** Live seat state when signed in, the local store otherwise. */
        const seat = mine.live ? mine.seats[e.id] : social.seats[e.id];
        const hosting = mine.live ? e.host_id === uid : e.host_id === ME;
        const waiting = mine.live ? asks.requests.filter((r) => r.event_id === e.id) : [];

        // needsSabitDecision and sabitIsOpen both test against ME, the seed
        // store's hardcoded id, so they are only right when signed out.
        const queueOpen = mine.live ? (sabitEcho ?? e.sabit_open) : sabitIsOpen(e, social);
        const askSabit = mine.live
          ? (hosting && e.seats_total != null && e.seats_taken >= e.seats_total && !queueOpen && sabitEcho === null)
          : needsSabitDecision(e, social);

        // In seed mode the thread id comes from the local store; live, the
        // server makes it and checks that you are entitled to be in it.
        const goToThread = () => run(async () =>
          nav(`/chats/${mine.live ? await openEventThread(e.id) : ensureEventThread(e.id)}`));

        const sit = () => gate(async () => {
          setSeatError(null);
          if (!mine.live) { nav(`/chats/${sakay(e.id)}`); return; }
          try {
            const got = await takeSeat(e.id);
            mine.refresh();
            if (got === "confirmed") nav(`/chats/${await openEventThread(e.id)}`);
          } catch (err) {
            setSeatError(err instanceof Error ? err.message : "Could not take a seat.");
          }
        });

        const decide = async (id: string, yes: boolean) => {
          setSeatError(null);
          try { await decideSeat(id, yes); asks.refresh(); }
          catch (err) { setSeatError(err instanceof Error ? err.message : "Could not do that."); }
        };

        return (
          <>
            {seatError && <p className="seaterror">{seatError}</p>}

            {hosting ? (
              <>
                {/* Your own table. Never a Sakay na button: you are already there. */}
                {waiting.length > 0 && (
                  <div className="asks">
                    <div className="t-label">{waiting.length === 1 ? "1 person wants a seat" : `${waiting.length} people want a seat`}</div>
                    {waiting.map((r) => (
                      <div className="askrow" key={r.id}>
                        <span className="askwho">{r.display_name ?? "A kababayan"}{r.region_ph ? <i> · {r.region_ph}</i> : null}</span>
                        <span className="askacts">
                          <button className="btn btn-sm btn-outline" onClick={() => decide(r.id, false)}>No</button>
                          <button className="btn btn-sm btn-sakay" onClick={() => decide(r.id, true)}>Let them in</button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {askSabit ? (
                  <div className="sabitask">
                    <p className="t-caption">Your table is full. Open a sabit list so people can wait for a seat?</p>
                    <div className="sabitrow">
                      <button className="btn btn-host" disabled={kapitBusy} onClick={() => run(async () => {
                        if (mine.live) { await setSabitOpen(e.id, true); setSabitEcho(true); mine.refresh(); }
                        else openSabitList(e.id);
                      })}>Open the sabit list</button>
                      <button className="btn btn-ghost" disabled={kapitBusy} onClick={() => run(async () => {
                        if (mine.live) { await setSabitOpen(e.id, false); setSabitEcho(false); mine.refresh(); }
                        else closeSabitList(e.id);
                      })}>Not this time</button>
                    </div>
                  </div>
                ) : (
                  <button className="btn btn-outline btn-block" disabled={kapitBusy} onClick={goToThread}>You're hosting — open the thread</button>
                )}
              </>
            ) : seat === "sabit" ? (
              <button className="btn btn-outline btn-block" disabled>You're on the sabit list — #{mine.live ? (mine.places[e.id] ?? "?") : sabitPlace(e.id)}</button>
            ) : seat === "confirmed" ? (
              <button className="btn btn-outline btn-block" disabled={kapitBusy} onClick={goToThread}>You're in — open the thread</button>
            ) : seat === "declined" ? (
              <button className="btn btn-outline btn-block" disabled>{host} couldn't fit you in this time</button>
            ) : seat === "pending" ? (
              <button className="btn btn-sakay btn-block" disabled>Waiting for {host} to confirm</button>
            ) : full ? (
              queueOpen
                ? <button className="btn btn-outline btn-block" disabled={kapitBusy} onClick={() => gate(() => run(async () => {
                    if (!mine.live) { sabit(e.id); return; }
                    await takeSeat(e.id);
                    mine.refresh();
                  }))}>Join the sabit list</button>
                : <button className="btn btn-outline btn-block" disabled>This one's full</button>
            ) : (
              <button className="btn btn-sakay btn-block" onClick={sit}>
                Sakay na{e.open_to_everyone === false ? " — ask for a seat" : seats ? ` — ${seats.total - seats.taken} seats left` : ""}
              </button>
            )}
          </>
        );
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

      {/* This line sits on the screen where someone decides whether to go to a
          stranger's house, so it must not claim more than is true. It used to
          say verified hosts have ID on file. Nothing collects ID. */}
      <p className="safety">{item.kind === "person" ? "Only their general area is shown — never an exact location." : item.kind === "event" ? <>Exact address is shared once the host confirms you. kAppit does not check anyone's identity, so treat a host as you would any stranger.</> : "Public business — exact address shown."}</p>
    </div>
  );
}
