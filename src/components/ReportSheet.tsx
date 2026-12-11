import { useEffect, useState } from "react";
import { REPORT_REASONS, reasonBlocks, type ReasonId } from "../lib/safety";
import "./ReportSheet.css";

interface Props {
  label: string;
  person: { id: string; name: string } | null;
  onClose: () => void;
  /** Files the report. Safe to call while the sheet is open — it unmounts nothing. */
  onSubmit: (r: { reason: ReasonId; note: string; alsoBlock: boolean }) => void;
  /**
   * Runs when the confirmation is dismissed. The block lives here, not in onSubmit:
   * blocking removes the person from the board, which unmounts the detail view and
   * would tear this sheet down before anyone read it.
   */
  onDone: (r: { alsoBlock: boolean }) => void;
}

/**
 * Picking a reason is the whole report; the note is optional and most people
 * leave it. "Also block" is ticked by default for the reasons where carrying on
 * seeing the person would be absurd, but it stays a checkbox: someone reporting
 * a friend's bad photo shouldn't lose the friend.
 */
export default function ReportSheet({ label, person, onClose, onSubmit, onDone }: Props) {
  const [reason, setReason] = useState<ReasonId | null>(null);
  const [note, setNote] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !done) onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose, done]);

  const pick = (id: ReasonId) => { setReason(id); setAlsoBlock(!!person && reasonBlocks(id)); };

  if (done) {
    return (
      <div className="reportwrap" onClick={() => onDone({ alsoBlock })}>
        <div className="reportsheet thanks" onClick={(e) => e.stopPropagation()}>
          <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
          <h3 className="t-card">Thank you</h3>
          <p className="t-caption">
            We read every report. {alsoBlock && person ? `${person.name.split(" ")[0]} is blocked, so you won't see them again.` : "You can block them any time from the same menu."}
          </p>
          <button className="btn btn-primary btn-block" onClick={() => onDone({ alsoBlock })}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="reportwrap" onClick={onClose}>
      <div className="reportsheet" role="dialog" aria-modal="true" aria-label={`Report ${label}`} onClick={(e) => e.stopPropagation()}>
        <h3 className="t-card">Report {label}</h3>
        <p className="t-caption">What's wrong? This is private — they're never told.</p>

        <div className="reasons">
          {REPORT_REASONS.map((r) => (
            <button
              key={r.id}
              className={`reason${reason === r.id ? " on" : ""}`}
              aria-pressed={reason === r.id}
              onClick={() => pick(r.id)}
            >
              <i /><span>{r.label}</span>
            </button>
          ))}
        </div>

        <label className="notelabel">
          Anything you want to add?
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={600}
            placeholder="Optional. What happened, and when."
          />
        </label>

        {person && (
          <label className="blockrow">
            <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
            <span>Also block {person.name.split(" ")[0]} — their pin, events and messages go away</span>
          </label>
        )}

        <div className="reportacts">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            disabled={!reason}
            onClick={() => { onSubmit({ reason: reason!, note: note.trim(), alsoBlock }); setDone(true); }}
          >Send report</button>
        </div>
      </div>
    </div>
  );
}
