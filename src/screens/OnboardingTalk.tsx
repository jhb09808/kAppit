import { useEffect, useRef, useState } from "react";
import { PROVINCES } from "../lib/ph";
import { BLANK, pathFor, type Answers, type Beat } from "./onboardingBeats";

/**
 * Kap asking, you answering.
 *
 * The questions run over the finished film: Kap crosses to the left, the box
 * takes the bottom, and the artwork stays where it is. Nothing is collected
 * anywhere yet; this hands the answers up when it is done with them.
 */

interface Props {
  onDone: (a: Answers, account: boolean) => void;
}

/** **bold** only. The lines are written here, so there is nothing else to parse. */
function Say({ text }: { text: string }) {

  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith("**") ? <b key={i}>{part.slice(2, -2)}</b> : part,
      )}
    </>
  );
}

export default function OnboardingTalk({ onDone }: Props) {
  const [answers, setAnswers] = useState<Answers>(BLANK);
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const previewsRef = useRef(previews);
  previewsRef.current = previews;

  /* An object URL is a live handle into the browser's memory. Dropping the
     reference does not free it, so each one is revoked the moment its slot
     changes and all of them when the screen goes. */
  function put(i: number, f: File | null) {
    setPreviews((p) => {
      if (p[i]) URL.revokeObjectURL(p[i]);
      const next = { ...p };
      if (f) next[i] = URL.createObjectURL(f);
      else delete next[i];
      return next;
    });
    setAnswers((a) => {
      const photos = a.photos.slice();
      if (f) photos[i] = f;
      else delete photos[i];
      return { ...a, photos };
    });
  }

  useEffect(() => () => {
    for (const u of Object.values(previewsRef.current)) URL.revokeObjectURL(u);
  }, []);

  const [at, setAt] = useState(0);
  const [lift, setLift] = useState(0);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const path = pathFor(answers);
  const beat: Beat | undefined = path[at];

  /* A focused field raises the keyboard over the bottom of a fixed layout,
     which is exactly where Kap's line and the answer live. visualViewport is
     the only thing that reports the keyboard honestly, so the stage rides up
     by whatever it has taken. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setLift(Math.max(0, window.innerHeight - vv.height));
    vv.addEventListener("resize", onResize);
      return () => vv.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (beat?.kind === "text" || beat?.kind === "longtext") inputRef.current?.focus();
  }, [at, beat?.kind]);

  /**
   * One photo slot. A label wrapping a hidden file input is the only way to
   * get a styleable picker: a bare <input type="file"> cannot be made to look
   * like anything, and tapping it in script is blocked on iOS unless the tap
   * lands on the input itself. The label IS the tap target.
   */
  function Slot({ i, pub }: { i: number; pub?: boolean }) {
    const file = answers.photos[i];
    const url = previews[i];
    return (
      <label className={"onbshot" + (pub ? " pub" : "") + (file ? " has" : "")}>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";          /* so picking the same file twice fires */
            if (f) put(i, f);
          }}
        />
        {url ? <img src={url} alt="" /> : <span>{pub ? "Public" : "+"}</span>}
        {file && (
          <button
            type="button"
            className="onbdrop"
            aria-label="Remove photo"
            onClick={(e) => { e.preventDefault(); put(i, null); }}
          >&times;</button>
        )}
      </label>
    );
  }


  if (!beat) return null;

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) =>
    setAnswers((a) => ({ ...a, [k]: v }));

  const next = () => {
    if (at >= path.length - 1) return onDone(answers, false);
    setAt(at + 1);
  };

  const choose = (i: number) => {
    if (beat.id === "done") return onDone(answers, i === 0);
    if (beat.field === "bornPh") set("bornPh", i === 0);
    else if (beat.field === "location") set("location", i === 0);
    next();
  };

  const toggleBadge = (b: string) =>
    set("badges", answers.badges.includes(b)
      ? answers.badges.filter((x) => x !== b)
      : [...answers.badges, b]);

  return (
    <div className="onbtalk" style={lift ? { transform: `translateY(-${lift}px)` } : undefined}>
      <div className="onbanswer">
        {beat.kind === "text" && (
          <input
            ref={inputRef as React.Ref<HTMLInputElement>}
            className="onbfield"
            value={String(answers[beat.field!] ?? "")}
            placeholder={beat.placeholder}
            onChange={(e) => set(beat.field!, e.target.value as never)}
            onKeyDown={(e) => e.key === "Enter" && next()}
            enterKeyHint="next"
            autoComplete="off"
          />
        )}

        {beat.kind === "homePh" && (
          <>
            <select
              className="onbfield onbsel"
              value={answers.province}
              onChange={(e) => set("province", e.target.value)}
            >
              <option value="">Pick a province</option>
              {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <input
              className="onbfield"
              value={answers.town}
              placeholder="City or town"
              onChange={(e) => set("town", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && next()}
              enterKeyHint="next"
              autoComplete="off"
            />
          </>
        )}

        {beat.kind === "longtext" && (
          <textarea
            ref={inputRef as React.Ref<HTMLTextAreaElement>}
            className="onbfield onbtall"
            value={answers.bio}
            placeholder={beat.placeholder}
            maxLength={250}
            onChange={(e) => set("bio", e.target.value)}
          />
        )}

        {beat.kind === "choice" && (
          <div className="onbopts">
            {beat.options!.map((o, i) => (
              <button key={o} className={`onbopt${i === 0 ? " lead" : ""}`} onClick={() => choose(i)}>
                {o}
              </button>
            ))}
          </div>
        )}

        {beat.kind === "tiles" && (
          <div className="onbpanel onbtiles">
            {beat.tiles!.map((t) => (
              <button
                key={t}
                className={`onbtile${answers.badges.includes(t) ? " on" : ""}`}
                aria-pressed={answers.badges.includes(t)}
                onClick={() => toggleBadge(t)}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        {beat.kind === "photos" && (
          <div className="onbpanel onbshots">
            <div className="onbrow">
              {[0, 1].map((i) => <Slot key={i} i={i} pub />)}
            </div>
            <div className="onbrow small">
              {[2, 3, 4].map((i) => <Slot key={i} i={i} />)}
            </div>
            <div className="onbcap">
              <span>Anyone sees these two</span>
              <span>These open on a kapit</span>
            </div>
          </div>
        )}

        {beat.kind !== "choice" && beat.kind !== "continue" && (
          <button className="onbnext" onClick={next}>Next</button>
        )}
      </div>

      <div className="onbsay" onClick={beat.kind === "continue" ? next : undefined}>
        <span className="onbname">Kap</span>
        <Say text={beat.say} />
        {beat.kind === "continue" && <span className="onbgo" aria-hidden="true" />}
      </div>

      {beat.skippable && beat.kind !== "choice" && (
        <button className="onbskip" onClick={next}>Skip</button>
      )}
    </div>
  );
}
