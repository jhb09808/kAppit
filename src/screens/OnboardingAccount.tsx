import { useState } from "react";
import {
  PROVIDER_LABEL, enabledProviders, signInWithEmail, signInWithProvider,
  signUpWithEmail, type OAuthProvider,
} from "../lib/auth";
import { markIntroDone } from "../lib/onboarded";

/**
 * The account step, in the middle of Kap's conversation rather than in front
 * of it.
 *
 * This is the same auth as SignIn and calls the same four functions. What
 * differs is where it lands: SignIn navigates to the map because it is
 * somewhere a person arrives on purpose, whereas this is a step inside
 * something already running, so it hands control back to Kap and the
 * questions continue.
 *
 * Email signup carries the date of birth, where handle_new_user reads it and
 * refuses anyone under eighteen before the account exists. OAuth carries no
 * such thing, so a provider signup reports back that Kap still has to ask.
 */

type Props = {
  /** needsBirthday is false only when this step collected one itself. */
  onAuthed: (needsBirthday: boolean) => void;
};

type Mode = "up" | "in";

export default function OnboardingAccount({ onAuthed }: Props) {
  const [mode, setMode] = useState<Mode>("up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const providers = enabledProviders();

  /* Same bound the database applies, checked here only so the refusal comes
     back in words rather than as a failed signup. */
  const eighteen = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().slice(0, 10);
  })();
  const tooYoung = mode === "up" && birthDate !== "" && birthDate > eighteen;

  async function run(fn: () => Promise<void>, then?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      then?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again?");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || tooYoung) return;
    if (mode === "up") {
      if (!birthDate) return;
      run(() => signUpWithEmail(email, password, birthDate), () => onAuthed(false));
    } else {
      /* Signing in says nothing about whether that account ever gave a date,
         so Kap asks and the beat drops itself if the profile already has one. */
      run(() => signInWithEmail(email, password), () => onAuthed(true));
    }
  }

  return (
    <div className="onbacct">
      <div className="onbacctbox">
        <h2>{mode === "up" ? "Make an account" : "Welcome back"}</h2>
        <p className="onbacctsub">
          {mode === "up"
            ? "So everything you tell Kap next is still here tomorrow."
            : "Sign in and we will pick up where you left off."}
        </p>

        {providers.length > 0 && (
          <>
            <div className="onbacctprov">
              {providers.map((p: OAuthProvider) => (
                <button
                  key={p}
                  type="button"
                  className={`btn btn-outline btn-block siprov ${p}`}
                  disabled={busy}
                  onClick={() => {
                    /* A provider leaves the app and comes back through a
                       redirect, so the film must not be waiting on return. */
                    markIntroDone();
                    run(() => signInWithProvider(p));
                  }}
                >
                  {PROVIDER_LABEL[p]}
                </button>
              ))}
            </div>
            <div className="onbacctor"><span>or</span></div>
          </>
        )}

        <form onSubmit={submit}>
          <label>
            Email
            <input
              type="email" value={email} required autoComplete="email"
              placeholder="you@example.com"
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password" value={password} required minLength={8}
              autoComplete={mode === "up" ? "new-password" : "current-password"}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {mode === "up" && (
            <label>
              Date of birth
              <input
                type="date" value={birthDate} required max={eighteen}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </label>
          )}

          {tooYoung && <p className="onbwarn">kAppit is for people 18 and over.</p>}
          {error && <p className="onbwarn">{error}</p>}

          <button className="onbnext" type="submit" disabled={busy || tooYoung}>
            {busy ? "One moment" : mode === "up" ? "Create account" : "Sign in"}
          </button>
        </form>

        <button
          type="button"
          className="onbacctswap"
          onClick={() => { setError(null); setMode(mode === "up" ? "in" : "up"); }}
        >
          {mode === "up" ? "I already have an account" : "I need an account"}
        </button>
      </div>
    </div>
  );
}
