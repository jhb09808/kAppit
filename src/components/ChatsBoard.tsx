import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ME, isUnread, lastAt, nameOf, threadTitle, threadWith, useSocial, type Thread } from "../lib/social";
import KapitRequests from "./KapitRequests";

/** The Chats stop: threads only. Reading one is still a full screen. */
export default function ChatsBoard() {
  const nav = useNavigate();
  const social = useSocial();

  const { requests, inbox } = useMemo(() => {
    const sorted = [...social.threads].sort((a, b) => lastAt(b) - lastAt(a));
    return {
      requests: sorted.filter((t) => t.status === "pending" && t.started_by !== ME),
      inbox: sorted.filter((t) => !(t.status === "pending" && t.started_by !== ME)),
    };
  }, [social.threads]);

  const initials = (id: string) => nameOf(id).split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

  const row = (t: Thread) => {
    const last = t.messages[t.messages.length - 1];
    return (
      <button key={t.id} className={`hcrow${isUnread(t) ? " unread" : ""}`} onClick={() => nav(`/chats/${t.id}`)}>
        <span className={`hcav ${t.kind === "dm" ? "dm" : "event"}`}>{initials(threadWith(t))}</span>
        <span className="hcmid">
          <span className="hct">{threadTitle(t)}</span>
          <span className="hcp">{last ? `${last.author_id === ME ? "You: " : ""}${last.body}` : "No messages yet"}</span>
        </span>
        {isUnread(t) && <i className="hcdot" />}
      </button>
    );
  };

  // Kapit requests render above the empty state too, not instead of it: someone
  // with no threads yet is exactly the person most likely to have one waiting.
  if (social.threads.length === 0) {
    return (
      <div className="chatsboard">
        <KapitRequests />
        <div className="empty">
          <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
          <p className="t-card">No chats yet</p>
          <p className="t-caption">Take a seat at a meal and its thread opens here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="chatsboard">
      <KapitRequests />
      {requests.length > 0 && (
        <>
          <div className="bsec">Requests<span className="bcount">{requests.length}</span></div>
          {requests.map(row)}
        </>
      )}
      {inbox.length > 0 && requests.length > 0 && <div className="bsec">Inbox</div>}
      {inbox.map(row)}
    </div>
  );
}
