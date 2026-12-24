import { useState } from "react";
import { signOut } from "../lib/auth";
import { EARLIEST_BIRTH_DATE, isAdult, setBirthDate, todayISO } from "../lib/age";
import "./SignIn.css";

/**
 * For accounts that never answered: anyone who came in through OAuth, which
 * does not pass through the signup form, and everyone who had an account
 * before the gate existed.
 *
 * It stands in front of the whole app rather than guarding one action, because
 * the thing being gated is being among other people at all, not any one tap.
 * Signing out is the way past it, which is the honest option for someone who
 * cannot answer.
 */
export default function AgeGate({ onDone }: { onDone: () => void }) {
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdult(date)) {
      setError("kAppit is for adults. You need to be 18 to use it.");
      return;
    }
    setBusy(true); setError(null);
    try {
      await setBirthDate(date);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="signin">
      <div className="sibox">
        <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" className="sikap" />
        <h1 className="t-title">One more thing</h1>
        <p className="t-caption">
          kAppit puts you on a map with people nearby and lets them message you, so we
          need to know your date of birth before you go any further.
        </p>

        <form onSubmit={submit}>
          <label className="sifield">
            Date of birth
            <input
              type="date" value={date} onChange={(e) => setDate(e.target.value)}
              required min={EARLIEST_BIRTH_DATE} max={todayISO()} autoComplete="bday" autoFocus
            />
          </label>

          {error && <p className="sierror">{error}</p>}

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? "One moment…" : "Continue"}
          </button>
        </form>

        <p className="t-caption agenote">You answer this once. The date stays on our side; other people see nothing but your age, and only on the dating layer.</p>

        <button className="siskip" onClick={() => signOut()}>Sign out instead</button>
      </div>
    </div>
  );
}
