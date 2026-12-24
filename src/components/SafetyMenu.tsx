import { useEffect, useRef, useState } from "react";
import { useSettings } from "../lib/settings";
import { severTies } from "../lib/social";
import {
  blockPerson, fileReport, fileReportLive, unblockPerson, useBlocks, type ReportKind,
} from "../lib/safety";
import ReportSheet from "./ReportSheet";
import "./SafetyMenu.css";

interface Props {
  kind: ReportKind;
  /** The thing being reported: a person, event, business or thread id. */
  subjectId: string;
  /** Who a block would land on. Null for a business, which has no owner in the model. */
  person: { id: string; name: string } | null;
  /** What the person is looking at, for the sheet's heading. */
  label: string;
  /** Called after a block lands. A screen about the blocked person has to leave. */
  onBlocked?: () => void;
}

/**
 * The quiet corner of every detail view. Nobody goes looking for it until they
 * need it, and when they do it has to be where they expect: top right, one tap.
 */
export default function SafetyMenu({ kind, subjectId, person, label, onBlocked }: Props) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { settings, update } = useSettings();
  const blocks = useBlocks();
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const blocked = person
    ? (blocks.live ? blocks.ids.includes(person.id) : settings.blocked.includes(person.id))
    : false;

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const block = async () => {
    if (!person) return;
    setError(null);
    if (!blocks.live) {
      update({ blocked: [...settings.blocked, person.id] });
      severTies(person.id);
      setOpen(false);
      onBlocked?.();
      return;
    }
    try {
      // The trigger on blocks severs the kapit, the seats and the thread, so
      // there is nothing to tear down here.
      await blockPerson(person.id);
      blocks.refresh();
      setOpen(false);
      onBlocked?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through.");
    }
  };

  const unblock = async () => {
    if (!person) return;
    setError(null);
    if (!blocks.live) {
      update({ blocked: settings.blocked.filter((b) => b !== person.id) });
      setOpen(false);
      return;
    }
    try {
      await unblockPerson(person.id);
      blocks.refresh();
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through.");
    }
  };

  return (
    <div className="safetymenu" ref={box}>
      <button className="smbtn" aria-label="More options" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">···</span>
      </button>

      {error && <p className="smerr" role="alert">{error}</p>}

      {open && (
        <div className="smpop" role="menu">
          <button role="menuitem" onClick={() => { setReporting(true); setOpen(false); }}>Report</button>
          {person && (blocked
            ? <button role="menuitem" onClick={unblock}>Unblock {person.name.split(" ")[0]}</button>
            : <button role="menuitem" className="danger" onClick={block}>Block {person.name.split(" ")[0]}</button>)}
        </div>
      )}

      {reporting && (
        <ReportSheet
          label={label}
          person={person}
          onClose={() => setReporting(false)}
          onSubmit={({ reason, note }) => {
            const r = { kind, subject_id: subjectId, person_id: person?.id ?? null, reason, note };
            // The thank-you screen is not conditional on the write: a report that
            // fails to send is still a person who has told us something, and
            // making them repeat it is the wrong way round. It is logged instead.
            if (blocks.live) fileReportLive(r).catch((e) => console.error("report failed to file", e));
            else fileReport(r);
          }}
          onDone={({ alsoBlock }) => {
            setReporting(false);
            if (alsoBlock && person && !blocked) void block();
          }}
        />
      )}
    </div>
  );
}
