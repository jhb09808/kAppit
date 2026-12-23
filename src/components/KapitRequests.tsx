import { useState } from "react";
import { decideKapit, useKapitRequests } from "../lib/kapits";
import "./KapitRequests.css";

/**
 * People waiting on you to answer. This sits above the message list on both chat
 * surfaces because a kapit request has nowhere else to be: unlike a seat, there
 * is no event of yours to open and find it on. Without this the request is
 * invisible and the person waits forever.
 */
export default function KapitRequests() {
  const { requests, refresh, live } = useKapitRequests();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!live || requests.length === 0) return null;

  const answer = async (personId: string, accept: boolean) => {
    setBusy(personId);
    setError(null);
    try {
      await decideKapit(personId, accept);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through.");
    } finally {
      setBusy(null);
    }
  };

  const initials = (name: string | null) =>
    (name ?? "Kababayan").split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="kqwrap">
      <div className="kqsec">Kapit requests<span className="kqcount">{requests.length}</span></div>
      {error && <p className="kqerr">{error}</p>}
      {requests.map((r) => (
        <div key={r.person_id} className="kqrow">
          <span className="kqav">{initials(r.display_name)}</span>
          <span className="kqmid">
            <span className="kqt">{r.display_name ?? "A kababayan"}</span>
            <span className="kqp">{r.region_ph ? `From ${r.region_ph}` : "Wants to kapit"}</span>
          </span>
          <span className="kqact">
            <button
              className="btn btn-primary btn-sm"
              disabled={busy === r.person_id}
              onClick={() => answer(r.person_id, true)}
            >Kapit back</button>
            <button
              className="btn btn-ghost btn-sm"
              disabled={busy === r.person_id}
              onClick={() => answer(r.person_id, false)}
            >Not now</button>
          </span>
        </div>
      ))}
    </div>
  );
}
