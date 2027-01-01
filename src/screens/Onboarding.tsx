import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { splashGone } from "../lib/boot";
import { useUserId } from "../lib/auth";
import { introDone, markOnboarded } from "../lib/onboarded";
import { BLANK, gateIndex } from "./onboardingBeats";
import OnboardingTalk from "./OnboardingTalk";
import "./Onboarding.css";

/**
 * The opening film.
 *
 * Nine beats of nothing but artwork: six layers of a place assembling itself,
 * then Kap, then his welcome. It asks for nothing and it is the only chance
 * the app gets to be a place rather than a form.
 *
 * The layers are one canvas cut into pieces, so they are stacked and faded in
 * rather than positioned. Every piece is the full frame with everything but
 * its own subject transparent, which is why they can simply sit on top of one
 * another in source order.
 */

const LAYERS = ["01", "02", "03", "04", "05", "06", "09"];
const KAP_AT = 6;        // Kap lands after the six scene layers
const HELLO_AT = 7;      // his bubble a beat later, never with him
const FOLIAGE_AT = 8;    // 09 closes the frame around the whole thing
const BEATS = 9;
const PACE = 800;

export default function Onboarding() {
  const nav = useNavigate();
  const [beat, setBeat] = useState(0);
  const [ready, setReady] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const calm =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* The first layer is 25KB and the rest arrive behind it. Waiting on that one
     keeps the film from starting against an empty frame on a slow connection;
     waiting on all of them would hold the opening for a quarter of a megabyte. */
  useEffect(() => {
    let live = true;
    const first = new Image();
    first.src = "/onboarding/01.webp";
    /* both: the artwork has to be decoded AND the splash has to be out of the
       way, or the film plays to nobody behind the logo */
    const start = () => Promise.all([splashGone]).then(() => live && setReady(true));
    first.decode().then(start, start);
    for (const n of [...LAYERS.slice(1), "kap", "hello"]) {
      new Image().src = `/onboarding/${n}.webp`;
    }
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (calm) {
      setBeat(BEATS - 1);     // no reveal, just the finished picture
      return;
    }
    const tick = () => {
      setBeat((b) => {
        if (b >= BEATS - 1) return b;
        timer.current = window.setTimeout(tick, PACE);
        return b + 1;
      });
    };
    timer.current = window.setTimeout(tick, PACE);
    return () => window.clearTimeout(timer.current);
  }, [ready, calm]);

  /* Coming back from an OAuth redirect, the film has already been watched and
     the account already made. Replaying it to someone mid-signup is the one
     thing this screen must not do, so the intro flag sends them straight to
     Kap's questions, which is where they were. */
  const uid = useUserId();
  const resuming = introDone();
  const [talking, setTalking] = useState(resuming);

  const leave = () => {
    markOnboarded(uid);
    nav("/", { replace: true });
  };

  const done = beat >= BEATS - 1;

  return (
    <div className={`onb${talking ? " talking" : ""}`} onClick={done && !talking ? () => setTalking(true) : undefined}>
      <div className="onbstage">
      <div className="onbscene">
        {LAYERS.map((n, i) => {
          /* the first six are the scene and land a beat each; 09 is held back
             to the end, after Kap and his bubble, to close the frame */
          const shown = i < 6 ? beat >= i : beat >= FOLIAGE_AT;
          return (
            <img
              key={n}
              src={`/onboarding/${n}.webp`}
              alt=""
              aria-hidden="true"
              className={`${n === "09" ? "onbfoliage" : ""}${shown ? " on" : ""}`}
            />
          );
        })}
      </div>

      <img
        className={`onbkap${beat >= KAP_AT ? " on" : ""}`}
        src="/onboarding/kap.webp"
        alt="Kap, the kAppit barangay captain"
      />
      <img
        className={`onbhello${beat >= HELLO_AT ? " on" : ""}`}
        src="/onboarding/hello.webp"
        alt="Maligayang pagdating"
      />

      {!talking && (
        <button className="onbskip" onClick={done ? () => setTalking(true) : leave}>
          {done ? "Tara na" : "Skip"}
        </button>
      )}

      {talking && <OnboardingTalk onDone={leave} resumeAt={resuming ? gateIndex(BLANK) + 1 : 0} />}
      </div>
    </div>
  );
}
