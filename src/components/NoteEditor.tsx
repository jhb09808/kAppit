import { useState } from "react";
import { NOTE_HOURS, NOTE_MAX, clearsIn, useMyNote } from "../lib/note";
import { useUserId } from "../lib/auth";
import "./NoteEditor.css";

/**
 * Your note, on the You screen.
 *
 * Edited here rather than on your own profile card, because this is where
 * everything else about you is edited and a second place to change the same
 * field is a second place to forget.
 */
export default function NoteEditor() {
  const uid = useUserId();
  const { note, loading, save } = useMyNote(uid);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
    finally { setBusy(false); }
  };

  if (!uid) return <p className="t-caption nehint">Sign in to add a note.</p>;

  const editing = draft !== null;

  if (!editing) {
    return (
      <>
        {note ? (
          <div className="nebubble">
            <p className="netext">{note.text}</p>
            <div className="nerow">
              <span className="nelife">{clearsIn(note.until)}</span>
              <button type="button" className="nelink" disabled={busy}
                      onClick={() => setDraft(note.text)}>Edit</button>
              <button type="button" className="nelink nedel" disabled={busy}
                      onClick={() => void run(() => save(""))}>Delete</button>
            </div>
          </div>
        ) : (
          <button type="button" className="neadd" disabled={busy || loading}
                  onClick={() => setDraft("")}>
            {loading ? "Loading…" : "+ Add a note"}
          </button>
        )}
        {err && <p className="sierror nehint">{err}</p>}
        {!err && !note && (
          <p className="t-caption nehint">
            One line about right now, shown over your photo. It clears itself after {NOTE_HOURS} hours.
          </p>
        )}
      </>
    );
  }

  return (
    <>
      <textarea
        className="nebox"
        value={draft}
        maxLength={NOTE_MAX}
        rows={2}
        autoFocus
        placeholder="Free until 3. Halo-halo at Seafood City?"
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="nerow nerowend">
        <span className="necount">{draft.length} / {NOTE_MAX}</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                onClick={() => { setDraft(null); setErr(null); }}>Cancel</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy}
                onClick={() => void run(async () => { await save(draft); setDraft(null); })}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
      {err && <p className="sierror nehint">{err}</p>}
    </>
  );
}
