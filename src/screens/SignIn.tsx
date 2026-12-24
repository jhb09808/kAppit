import { useCallback, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  PROVIDER_LABEL, enabledProviders, sendPasswordReset, signInWithEmail,
  signInWithProvider, signUpWithEmail, type OAuthProvider,
} from "../lib/auth";
import Captcha, { captchaOn, type CaptchaHandle } from "../components/Captcha";
import { EARLIEST_BIRTH_DATE, isAdult, todayISO } from "../lib/age";
import { hasBackend } from "../lib/supabase";
import "./SignIn.css";

type Mode = "in" | "up" | "reset";

const COPY: Record<Mode, { title: string; sub: string; action: string }> = {
  in: { title: "Welcome back", sub: "Sign in to kapit, take a seat, and say hello.", action: "Sign in" },
  up: { title: "Make an account", sub: "You only need this to reach other people. Looking around stays open.", action: "Create account" },
  reset: { title: "Reset your password", sub: "We'll email you a link to set a new one.", action: "Send the link" },
};

/**
 * Plain letter marks, not brand logos: each logo comes with its own usage rules.
 * Apple gets none — its glyph is a private-use character that renders as a blank
 * box anywhere but an Apple device.
 */
const MARK: Partial<Record<OAuthProvider, string>> = { google: "G", facebook: "f" };

export default function SignIn() {
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const widget = useRef<CaptchaHandle>(null);
  const onToken = useCallback((t: string | null) => setCaptcha(t), []);

  const providers = enabledProviders();
  const copy = COPY[mode];

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); }
    catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      // Turnstile tokens are single use, so a second attempt with the same
      // one is refused for a reason that has nothing to do with the password.
      widget.current?.reset();
    }
    finally { setBusy(false); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (captchaOn && !captcha) {
      setError("Tick the box below to show you are not a robot.");
      return;
    }
    if (mode === "reset") {
      return run(async () => {
        await sendPasswordReset(email, captcha ?? undefined);
        setSent(`Check ${email} for the link.`);
      });
    }
    if (mode === "up") {
      // Checked here so the answer is a sentence rather than a database error.
      // handle_new_user checks it again, and that one is the gate.
      if (!isAdult(birthDate)) {
        setError("kAppit is for adults. You need to be 18 to make an account.");
        return;
      }
      return run(async () => {
        await signUpWithEmail(email, password, birthDate, captcha ?? undefined);
        setSent(`Check ${email} to confirm your account.`);
      });
    }
    return run(async () => { await signInWithEmail(email, password, captcha ?? undefined); nav("/"); });
  };

  if (!hasBackend) {
    return (
      <div className="signin">
        <div className="sibox">
          <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" className="sikap" />
          <h1 className="t-title">No backend yet</h1>
          <p className="t-caption">This build is running on seed data. Add your Supabase keys to .env.local to turn accounts on.</p>
          <button className="btn btn-outline btn-block" onClick={() => nav("/")}>Keep looking around</button>
        </div>
      </div>
    );
  }

  return (
    <div className="signin">
      <div className="sibox">
        <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" className="sikap" />
        <h1 className="t-title">{copy.title}</h1>
        <p className="t-caption">{copy.sub}</p>

        {sent ? (
          <>
            <p className="sisent">{sent}</p>
            <button className="btn btn-outline btn-block" onClick={() => { setSent(null); setMode("in"); }}>Back to sign in</button>
          </>
        ) : (
          <>
            {providers.length > 0 && mode !== "reset" && (
              <>
                <div className="siproviders">
                  {providers.map((p) => (
                    <button key={p} className={`siprov ${p}`} disabled={busy} onClick={() => run(() => signInWithProvider(p))}>
                      {MARK[p] && <span className="simark" aria-hidden="true">{MARK[p]}</span>}{PROVIDER_LABEL[p]}
                    </button>
                  ))}
                </div>
                <div className="sior"><span>or</span></div>
              </>
            )}

            <form onSubmit={submit}>
              <label className="sifield">
                Email
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" />
              </label>

              {mode !== "reset" && (
                <label className="sifield">
                  Password
                  <input
                    type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                    required minLength={8}
                    autoComplete={mode === "up" ? "new-password" : "current-password"}
                    placeholder={mode === "up" ? "At least 8 characters" : ""}
                  />
                </label>
              )}

              {mode === "up" && (
                <label className="sifield">
                  Date of birth
                  <input
                    type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)}
                    required min={EARLIEST_BIRTH_DATE} max={todayISO()} autoComplete="bday"
                  />
                </label>
              )}

              <Captcha ref={widget} onToken={onToken} />

              {error && <p className="sierror">{error}</p>}

              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? "One moment…" : copy.action}
              </button>

              {mode === "up" && (
                <p className="siagree">
                  Making an account means you agree to the{" "}
                  <Link to="/terms" state={{ from: "/signin" }}>Terms of Service</Link> and the{" "}
                  <Link to="/privacy" state={{ from: "/signin" }}>Privacy Policy</Link>.
                </p>
              )}
            </form>

            <div className="silinks">
              {mode === "in" && <>
                <button onClick={() => { setMode("up"); setError(null); }}>Make an account</button>
                <button onClick={() => { setMode("reset"); setError(null); }}>Forgot password</button>
              </>}
              {mode !== "in" && <button onClick={() => { setMode("in"); setError(null); }}>← Back to sign in</button>}
            </div>
          </>
        )}

        <button className="siskip" onClick={() => nav("/")}>Just looking around</button>
      </div>
    </div>
  );
}
