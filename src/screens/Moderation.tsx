import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "../components/Avatar";
import BackToMap from "../components/BackToMap";
import {
  hideEvent, loadReportedThread, removePersonPhoto, resolveReport, suspendPerson,
  unsuspendPerson, useIsModerator, useModeration,
  type ModPerson, type ModReport, type ThreadMessage,
} from "../lib/moderation";
import "./Moderation.css";

const when = (iso: string) => {
  const h = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 36e5));
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
};

/** A reported conversation, opened one report at a time. */
function Thread({ reportId }: { reportId: string }) {
  const [msgs, setMsgs] = useState<ThreadMessage[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (msgs === null && !err) {
    return (
      <button
        className="mdthreadopen"
        onClick={() => { loadReportedThread(reportId).then(setMsgs).catch((e) => setErr(e.message)); }}
      >
        Read the conversation
      </button>
    );
  }
  if (err) return <p className="mderr">{err}</p>;

  return (
    <div className="mdthread">
      {msgs!.length === 0 && <p className="t-caption">Nothing in this thread.</p>}
      {msgs!.map((m) => (
        <div key={m.id} className="mdmsg">
          <b>{m.sender_name}</b>
          <span>{m.body}</span>
        </div>
      ))}
    </div>
  );
}

function ReportCard({ r, onDone }: { r: ModReport; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); onDone(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
    finally { setBusy(false); }
  };

  return (
    <article className={`mdcard${r.handled_at ? " done" : ""}`}>
      <div className="mdtop">
        <span className={`mdreason r-${r.reason}`}>{r.reason}</span>
        <span className="mdkind">{r.kind}</span>
        <span className="mdwhen">{when(r.created_at)}</span>
      </div>

      <p className="mdwho">
        <b>{r.reported_name ?? "a business"}</b>
        {r.event_title && <> · {r.event_title}</>}
        <span className="t-caption"> reported by {r.reporter_name ?? "someone"}</span>
      </p>

      {r.note && <p className="mdnote">“{r.note}”</p>}

      {r.kind === "thread" && !r.handled_at && <Thread reportId={r.id} />}

      {err && <p className="mderr">{err}</p>}

      {r.handled_at ? (
        <p className="mddone">Handled{r.resolution ? ` · ${r.resolution}` : ""}</p>
      ) : (
        <div className="mdacts">
          <button disabled={busy} onClick={() => run(() => resolveReport(r.id, "no action"))}>
            Dismiss
          </button>
          {r.kind === "event" && (
            <button disabled={busy} className="warn" onClick={() => run(async () => {
              await hideEvent(r.subject_id, `report ${r.reason}`);
              await resolveReport(r.id, "table removed");
            })}>
              Remove the table
            </button>
          )}
          {r.reported_user_id && !r.reported_suspended_at && (
            <button disabled={busy} className="danger" onClick={() => run(async () => {
              await suspendPerson(r.reported_user_id!, `${r.reason}: ${r.note || "reported"}`);
              await resolveReport(r.id, "suspended");
            })}>
              Suspend
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function PersonRow({ p, onDone }: { p: ModPerson; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); onDone(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
    finally { setBusy(false); }
  };

  return (
    <article className={`mdperson${p.suspended_at ? " out" : ""}`}>
      <div className="mdpmain">
        <Avatar name={p.display_name} photoUrl={p.photo_url} size={46} square />
        <div>
          <div className="mdpname">{p.display_name}</div>
          <div className="t-caption">
            {p.open_reports} open of {p.total_reports} · {p.reasons.join(", ")} · {when(p.last_report_at)}
          </div>
          {p.suspended_at && <div className="mdsusp">Suspended · {p.suspended_reason}</div>}
        </div>
        {p.open_reports > 0 && <span className="mdcount">{p.open_reports}</span>}
      </div>

      {err && <p className="mderr">{err}</p>}

      <div className="mdacts">
        {p.photo_url && (
          <button disabled={busy} className="warn" onClick={() => {
            const why = window.prompt(`Why is ${p.display_name}'s photo being removed?`);
            if (why?.trim()) void run(() => removePersonPhoto(p.id, why));
          }}>
            Remove photo
          </button>
        )}
        {p.suspended_at ? (
          <button disabled={busy} onClick={() => run(() => unsuspendPerson(p.id, "lifted from the queue"))}>
            Lift the suspension
          </button>
        ) : (
          <button disabled={busy} className="danger" onClick={() => {
            const reason = window.prompt(`Why is ${p.display_name} being suspended?`);
            if (reason?.trim()) void run(() => suspendPerson(p.id, reason));
          }}>
            Suspend
          </button>
        )}
      </div>
    </article>
  );
}

/**
 * The queue. Grouped by person first, because three reports about one person
 * is a different thing from three reports about three people, and a flat list
 * of rows hides exactly that.
 */
export default function Moderation() {
  const nav = useNavigate();
  const isMod = useIsModerator();
  const { people, reports, loading, refresh } = useModeration();
  const [tab, setTab] = useState<"people" | "reports">("people");
  const [showDone, setShowDone] = useState(false);

  if (isMod === null) return <div className="mdwrap"><p className="t-caption">One moment…</p></div>;

  if (!isMod) {
    return (
      <div className="mdwrap">
        <h1 className="t-title">Not for you</h1>
        <p className="t-caption">This screen is for moderators.</p>
        <button className="btn btn-outline" onClick={() => nav("/")}>Back to the map</button>
      </div>
    );
  }

  const open = reports.filter((r) => !r.handled_at);
  const shown = showDone ? reports : open;

  return (
    <div className="mdwrap">
      {/* The queue had no way out at all for a moderator: the only Back was in
          the not-a-moderator branch, and the Shell has no nav behind it. */}
      <BackToMap />
      <header className="mdhead">
        <h1 className="t-title">Moderation</h1>
        <p className="t-caption">
          {open.length === 0 ? "Nothing waiting." : `${open.length} report${open.length === 1 ? "" : "s"} waiting.`}
        </p>
        <div className="mdtabs">
          <button className={tab === "people" ? "on" : ""} onClick={() => setTab("people")}>People</button>
          <button className={tab === "reports" ? "on" : ""} onClick={() => setTab("reports")}>Reports</button>
        </div>
      </header>

      {loading && <p className="t-caption">Loading…</p>}

      {!loading && tab === "people" && (
        people.length === 0
          ? <p className="t-caption">Nobody has been reported.</p>
          : people.map((p) => <PersonRow key={p.id} p={p} onDone={refresh} />)
      )}

      {!loading && tab === "reports" && (
        <>
          <label className="mdtoggle">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Show handled
          </label>
          {shown.length === 0
            ? <p className="t-caption">Nothing waiting.</p>
            : shown.map((r) => <ReportCard key={r.id} r={r} onDone={refresh} />)}
        </>
      )}
    </div>
  );
}
