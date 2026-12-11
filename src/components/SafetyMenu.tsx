import { useEffect, useRef, useState } from "react";
import { useSettings } from "../lib/settings";
import { severTies } from "../lib/social";
import { fileReport, type ReportKind } from "../lib/safety";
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
  const box = useRef<HTMLDivElement>(null);

  const blocked = person ? settings.blocked.includes(person.id) : false;

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const block = () => {
    if (!person) return;
    update({ blocked: [...settings.blocked, person.id] });
    severTies(person.id);
    setOpen(false);
    onBlocked?.();
  };

  const unblock = () => {
    if (!person) return;
    update({ blocked: settings.blocked.filter((b) => b !== person.id) });
    setOpen(false);
  };

  return (
    <div className="safetymenu" ref={box}>
      <button className="smbtn" aria-label="More options" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">···</span>
      </button>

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
            fileReport({ kind, subject_id: subjectId, person_id: person?.id ?? null, reason, note });
          }}
          onDone={({ alsoBlock }) => {
            setReporting(false);
            if (alsoBlock && person && !settings.blocked.includes(person.id)) {
              update({ blocked: [...settings.blocked, person.id] });
              severTies(person.id);
              onBlocked?.();
            }
          }}
        />
      )}
    </div>
  );
}
