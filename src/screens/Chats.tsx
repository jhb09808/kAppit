import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ME, acceptThread, ignoreThread, isUnread, lastAt, markRead, nameOf, send,
  threadTitle, threadWith, useSocial, type Thread,
} from "../lib/social";
import { events as seedEvents } from "../lib/seed";
import BackToMap from "../components/BackToMap";
import KapitRequests from "../components/KapitRequests";
import SafetyMenu from "../components/SafetyMenu";
import "./Chats.css";

const initials = (id: string) => nameOf(id).split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

function stamp(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  if (mins < 60 * 48) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Food share is vermilion, every other category is flan, people are ube. */
function avClass(t: Thread): string {
  if (t.kind === "dm") return "dm";
  const e = seedEvents.find((x) => x.id === t.event_id);
  return e?.category === "food_share" ? "food" : "event";
}

function subtitleFor(t: Thread): string {
  if (t.kind === "event") {
    const e = seedEvents.find((x) => x.id === t.event_id);
    return e ? `Event thread · ${nameOf(e.host_id)} hosting` : "Event thread";
  }
  return t.status === "pending" ? "Message request" : "Direct message";
}

function Row({ t, active, onClick }: { t: Thread; active: boolean; onClick: () => void }) {
  const last = t.messages[t.messages.length - 1];
  return (
    <button className={`crow${active ? " on" : ""}${isUnread(t) ? " unread" : ""}`} onClick={onClick}>
      <span className={`cav ${avClass(t)}`}>{initials(threadWith(t))}</span>
      <span className="cmid">
        <span className="ct">{threadTitle(t)}</span>
        <span className="cp">{last ? `${last.author_id === ME ? "You: " : ""}${last.body}` : "No messages yet"}</span>
      </span>
      <span className="cend">
        {last && <span className="cwhen">{stamp(last.created_at)}</span>}
        {isUnread(t) && <i className="cdot" />}
      </span>
    </button>
  );
}

export default function Chats() {
  const nav = useNavigate();
  const { id } = useParams();
  const social = useSocial();
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const { requests, inbox } = useMemo(() => {
    const sorted = [...social.threads].sort((a, b) => lastAt(b) - lastAt(a));
    return {
      requests: sorted.filter((t) => t.status === "pending" && t.started_by !== ME),
      inbox: sorted.filter((t) => !(t.status === "pending" && t.started_by !== ME)),
    };
  }, [social.threads]);

  const open = id ? social.threads.find((t) => t.id === id) ?? null : null;
  const incomingRequest = !!open && open.status === "pending" && open.started_by !== ME;
  const awaitingReply = !!open && open.status === "pending" && open.started_by === ME;
  const seat = open?.kind === "event" && open.event_id ? social.seats[open.event_id] : undefined;

  useEffect(() => { if (open) markRead(open.id); }, [open, open?.messages.length]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [open?.id, open?.messages.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!open || !draft.trim()) return;
    send(open.id, draft);
    setDraft("");
  };

  return (
    <div className={`chatscreen${open ? " reading" : ""}`}>
      <aside className="chatlist">
        <header className="chead"><BackToMap stop="chats" /><h2 className="t-title">Chats</h2></header>

        <KapitRequests />


        {requests.length > 0 && (
          <>
            <div className="csec">Requests<span className="ccount">{requests.length}</span></div>
            {requests.map((t) => <Row key={t.id} t={t} active={t.id === id} onClick={() => nav(`/chats/${t.id}`)} />)}
          </>
        )}

        {inbox.length > 0 && requests.length > 0 && <div className="csec">Inbox</div>}
        {inbox.map((t) => <Row key={t.id} t={t} active={t.id === id} onClick={() => nav(`/chats/${t.id}`)} />)}

        {social.threads.length === 0 && (
          <div className="cempty">
            <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
            <p className="t-card">No chats yet</p>
            <p className="t-caption">Take a seat at a meal and you'll land in its thread. Kapit someone to message them directly.</p>
          </div>
        )}
      </aside>

      <section className="chatthread">
        {!open && (
          <div className="cpick">
            <p className="t-caption">Pick a conversation.</p>
          </div>
        )}

        {open && (
          <>
            <header className="thead">
              <button className="tback" onClick={() => nav("/", { state: { stop: "chats" } })} aria-label="Back to chats">←</button>
              <span className={`cav ${avClass(open)}`}>{initials(threadWith(open))}</span>
              <span className="tinfo">
                <span className="t-card">{threadTitle(open)}</span>
                <span className="t-caption">{subtitleFor(open)}</span>
              </span>
              <SafetyMenu
                kind="thread"
                subjectId={open.id}
                person={{ id: threadWith(open), name: nameOf(threadWith(open)) }}
                label={threadTitle(open)}
                onBlocked={() => nav("/", { state: { stop: "chats" } })}
              />
            </header>

            {open.kind === "event" && seat === "pending" && (
              <p className="tnote">You have a seat held. {nameOf(threadWith(open))} shares the address once they confirm you.</p>
            )}
            {open.kind === "event" && seat === "confirmed" && (
              <p className="tnote confirmed">You're confirmed. The address is on the event.</p>
            )}

            <div className="tbody">
              {open.messages.map((m) => (
                <div key={m.id} className={`bub${m.author_id === ME ? " mine" : ""}`}>
                  <p>{m.body}</p>
                  <span className="bwhen">{stamp(m.created_at)}</span>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {incomingRequest && (
              <div className="treq">
                <p className="t-caption">{nameOf(open.started_by)} wants to message you. They can't send anything else until you accept.</p>
                <div className="trow">
                  <button className="btn btn-primary" onClick={() => acceptThread(open.id)}>Accept</button>
                  <button className="btn btn-ghost" onClick={() => { ignoreThread(open.id); nav("/chats"); }}>Ignore</button>
                </div>
              </div>
            )}

            {!incomingRequest && (
              <form className="tcompose" onSubmit={submit}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={awaitingReply ? "Waiting for them to accept…" : "Message"}
                  aria-label="Message"
                  disabled={awaitingReply && open.messages.length > 0}
                />
                <button className="btn btn-primary btn-sm" disabled={!draft.trim()}>Send</button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
