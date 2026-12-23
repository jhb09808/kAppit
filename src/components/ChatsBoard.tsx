import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useChatRows, type ChatRow } from "../lib/messages";
import KapitRequests from "./KapitRequests";

/**
 * The Chats stop: threads only. Reading one is still a full screen.
 *
 * This and the Chats screen used to each sort, filter and title the thread list
 * themselves, from social.ts. Both now take ChatRow from useChatRows, which is
 * also what made them work against the database without being rewritten twice.
 */
export default function ChatsBoard() {
  const nav = useNavigate();
  const { rows } = useChatRows();

  const { requests, inbox } = useMemo(() => ({
    requests: rows.filter((r) => r.isRequest && !r.lastFromMe),
    inbox: rows.filter((r) => !(r.isRequest && !r.lastFromMe)),
  }), [rows]);

  const row = (r: ChatRow) => (
    <button key={r.id} className={`hcrow${r.unread > 0 ? " unread" : ""}`} onClick={() => nav(`/chats/${r.id}`)}>
      <span className={`hcav ${r.avatar}`}>{r.initials}</span>
      <span className="hcmid">
        <span className="hct">{r.title}</span>
        <span className="hcp">{r.lastBody ? `${r.lastFromMe ? "You: " : ""}${r.lastBody}` : "No messages yet"}</span>
      </span>
      {r.unread > 0 && <i className="hcdot" />}
    </button>
  );

  // Kapit requests render above the empty state too, not instead of it: someone
  // with no threads yet is exactly the person most likely to have one waiting.
  if (rows.length === 0) {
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
