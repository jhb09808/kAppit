import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { acceptThread, ignoreThread, nameOf, useSocial } from "../lib/social";
import {
  markReadEither, sendEither, useChatRows, useChatThread, type ChatRow,
} from "../lib/messages";
import KapitRequests from "../components/KapitRequests";
import SearchBar from "../components/SearchBar";
import SafetyMenu from "../components/SafetyMenu";
import "./Chats.css";

function stamp(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  if (mins < 60 * 48) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function Row({ r, active, onClick }: { r: ChatRow; active: boolean; onClick: () => void }) {
  return (
    <button className={`crow${active ? " on" : ""}${r.unread > 0 ? " unread" : ""}`} onClick={onClick}>
      <span className={`cav ${r.avatar}`}>{r.initials}</span>
      <span className="cmid">
        <span className="ct">{r.title}</span>
        <span className="cp">{r.lastBody ? `${r.lastFromMe ? "You: " : ""}${r.lastBody}` : "No messages yet"}</span>
      </span>
      <span className="cend">
        {r.lastAt && <span className="cwhen">{stamp(r.lastAt)}</span>}
        {r.unread > 0 && <i className="cdot" />}
      </span>
    </button>
  );
}

export default function Chats() {
  const nav = useNavigate();
  const { id } = useParams();
  const social = useSocial();
  const { rows, live, refresh } = useChatRows();
  const thread = useChatThread(id);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  /* Searching chats means searching what was said, not just who said it.
     The thread list only carries the latest message, so this matches the
     name and that line; finding a word from deep inside a thread needs the
     server to search message bodies, which is its own piece of work. */
  const { requests, inbox } = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hit = (r: typeof rows[number]) =>
      !needle || [r.title, r.lastBody].filter(Boolean).join(" ").toLowerCase().includes(needle);
    const found = rows.filter(hit);
    return {
      requests: found.filter((r) => r.isRequest && !r.lastFromMe),
      inbox: found.filter((r) => !(r.isRequest && !r.lastFromMe)),
    };
  }, [rows, q]);

  const open = id ? rows.find((r) => r.id === id) ?? null : null;

  // Someone has written to you and is waiting. In seed mode that needs an
  // explicit accept; on the server, replying is the accept, so the compose box
  // stays and carries a note instead.
  const incomingRequest = !!open && open.isRequest && !open.lastFromMe;
  const awaitingReply = !!open && open.isRequest && open.lastFromMe;
  const seat = open?.eventId ? social.seats[open.eventId] : undefined;

  // Depends on the id, not the row: the row object is replaced every time the
  // list refreshes, which would mark read on every incoming message anywhere.
  const openId = open?.id;
  useEffect(() => {
    if (openId) markReadEither(live, openId);
  }, [live, openId, thread.messages.length]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [openId, thread.messages.length]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!open || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    const body = draft;
    setDraft("");
    try {
      await sendEither(live, open.id, body);
      thread.refresh();
      refresh();
    } catch (err) {
      setDraft(body);   // hand it back rather than losing what they typed
      setError(err instanceof Error ? err.message : "That didn't send.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`chatscreen${open ? " reading" : ""}`}>
      <aside className="chatlist">
        <header className="chead"><h2 className="t-title">Chats</h2></header>

        <div className="csearch">
          <SearchBar value={q} onChange={setQ}
                     placeholder="Search messages and people" />
        </div>

        <KapitRequests />

        {requests.length > 0 && (
          <>
            <div className="csec">Requests<span className="ccount">{requests.length}</span></div>
            {requests.map((r) => <Row key={r.id} r={r} active={r.id === id} onClick={() => nav(`/chats/${r.id}`)} />)}
          </>
        )}

        {inbox.length > 0 && requests.length > 0 && <div className="csec">Inbox</div>}
        {inbox.map((r) => <Row key={r.id} r={r} active={r.id === id} onClick={() => nav(`/chats/${r.id}`)} />)}
        {q.trim() && requests.length === 0 && inbox.length === 0 && (
          <p className="srchnone">No chats match &ldquo;{q.trim()}&rdquo;.</p>
        )}

        {rows.length === 0 && (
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
              <span className={`cav ${open.avatar}`}>{open.initials}</span>
              <span className="tinfo">
                <span className="t-card">{open.title}</span>
                <span className="t-caption">{open.subtitle}</span>
              </span>
              {open.otherId && (
                <SafetyMenu
                  kind="thread"
                  subjectId={open.id}
                  person={{ id: open.otherId, name: open.otherName ?? nameOf(open.otherId) }}
                  label={open.title}
                  onBlocked={() => nav("/", { state: { stop: "chats" } })}
                />
              )}
            </header>

            {open.eventId && seat === "pending" && (
              <p className="tnote">You have a seat held. The host shares the address once they confirm you.</p>
            )}
            {open.eventId && seat === "confirmed" && (
              <p className="tnote confirmed">You're confirmed. The address is on the event.</p>
            )}

            <div className="tbody">
              {thread.messages.map((m) => (
                <div key={m.id} className={`bub${m.mine ? " mine" : ""}`}>
                  <p>{m.body}</p>
                  <span className="bwhen">{stamp(m.sentAt)}</span>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {error && <p className="terror">{error}</p>}

            {incomingRequest && !live && (
              <div className="treq">
                <p className="t-caption">{open.otherName ?? "Someone"} wants to message you. They can't send anything else until you accept.</p>
                <div className="trow">
                  <button className="btn btn-primary" onClick={() => acceptThread(open.id)}>Accept</button>
                  <button className="btn btn-ghost" onClick={() => { ignoreThread(open.id); nav("/chats"); }}>Ignore</button>
                </div>
              </div>
            )}

            {incomingRequest && live && (
              <p className="tnote">{open.otherName ?? "They"} can't send anything else until you answer. Replying opens the thread; ignoring it closes nothing and costs you nothing.</p>
            )}

            {!(incomingRequest && !live) && (
              <form className="tcompose" onSubmit={submit}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={awaitingReply ? "Waiting for them to answer…" : "Message"}
                  aria-label="Message"
                  disabled={sending || awaitingReply}
                />
                <button className="btn btn-primary btn-sm" disabled={!draft.trim() || sending}>Send</button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
