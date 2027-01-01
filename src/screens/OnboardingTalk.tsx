import { useEffect, useMemo, useRef, useState } from "react";
import { PROVINCES } from "../lib/ph";
import { BLANK, pathFor, type Answers, type Beat } from "./onboardingBeats";
import OnboardingAccount from "./OnboardingAccount";
import { useUserId } from "../lib/auth";
import { saveBeat, savePhotos } from "../lib/onboardingSave";
import { markIntroDone } from "../lib/onboarded";

/**
 * Kap asking, you answering.
 *
 * The questions run over the finished film: Kap crosses to the left, the box
 * takes the bottom, and the artwork stays where it is. Nothing is collected
 * anywhere yet; this hands the answers up when it is done with them.
 */

interface Props {
  onDone: (a: Answers) => void;
  /** Where to pick up. Non-zero only when returning from an OAuth redirect. */
  resumeAt?: number;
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

export default function OnboardingTalk({ onDone, resumeAt = 0 }: Props) {
  const uid = useUserId();
  const signedIn = uid !== null;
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

  const [at, setAt] = useState(resumeAt);
  const [account, setAccount] = useState(false);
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


  /* The same bound the database applies, so the answer is refused here with a
     reason rather than accepted into a profile that never appears anywhere. */
  const eighteenYearsAgo = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().slice(0, 10);
  }, []);
  const tooYoung = answers.birthday !== "" && answers.birthday > eighteenYearsAgo;

  if (!beat) return null;

  if (account) {
    return (
      <OnboardingAccount
        onAuthed={(needsBirthday) => {
          setAnswers((a) => ({ ...a, needsBirthday }));
          setAccount(false);
          setAt(at + 1);
        }}
      />
    );
  }


  const set = <K extends keyof Answers>(k: K, v: Answers[K]) =>
    setAnswers((a) => ({ ...a, [k]: v }));

  /* The birthday is the one answer that cannot be left behind: both public
     views gate on it, so an empty or under-18 date means a profile nobody
     can ever see. Every other beat may be passed over. */
  const blocked = beat.kind === "date" && (answers.birthday === "" || tooYoung);

  const next = () => {
    if (blocked) return;

    /* Written as it is given, not collected and posted at the end. The
       account exists from the gate onward, so there is a row to write into,
       and leaving halfway then costs only the unanswered half.
       Not awaited: a profile write must never be the reason Kap pauses
       between two sentences. A failure is logged and the answer is still in
       hand for the final pass to retry. */
    if (uid) {
      saveBeat(uid, beat.id, answers).catch((e) =>
        console.warn("kAppit: could not save", beat.id, e),
      );
    }

    if (at >= path.length - 1) return finish();
    if (beat.gate && !signedIn) {
      markIntroDone();
      return setAccount(true);
    }
    setAt(at + 1);
  };

  /**
   * The last beat. Photos go here rather than at their own beat because they
   * are the slow part and nobody should watch an upload bar mid-conversation.
   * Everything else is already saved by now, so a failure here costs the
   * photos and not the profile.
   */
  async function finish() {
    if (uid && answers.photos.length) {
      try {
        await savePhotos(uid, answers.photos);
      } catch (e) {
        console.warn("kAppit: photos did not upload", e);
      }
    }
    onDone(answers);
  }

  const choose = (i: number) => {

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

        {beat.kind === "date" && (
          <>
            <input
              className="onbfield"
              type="date"
              value={answers.birthday}
              max={eighteenYearsAgo}
              onChange={(e) => setAnswers((a) => ({ ...a, birthday: e.target.value }))}
            />
            {tooYoung && <p className="onbwarn">kAppit is for people 18 and over.</p>}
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
          <button className="onbnext" onClick={next} disabled={blocked}>Next</button>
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
