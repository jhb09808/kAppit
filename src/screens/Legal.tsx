import { Link, useLocation, useNavigate } from "react-router-dom";
import Prose from "../components/Prose";
import privacy from "../legal/privacy.md?raw";
import terms from "../legal/terms.md?raw";
import "./Legal.css";

/**
 * Both documents live outside the Shell, so they are readable signed out and
 * before the age gate. Someone has to be able to read what they are agreeing
 * to before they agree to it, and someone who cannot pass the age gate still
 * has the right to read the privacy policy.
 *
 * One date for both, so they cannot drift apart. Change it when either
 * document changes in a way that matters.
 */
export const LAST_UPDATED = "24 December 2026";

export default function Legal({ doc }: { doc: "privacy" | "terms" }) {
  const nav = useNavigate();
  const loc = useLocation();

  // nav(-1) walked browser history, so reading the privacy policy, swapping
  // to the terms and pressing back landed on the privacy policy again. The
  // way out of a legal page is the You sheet, wherever you came in from.
  //
  // The exception is the sign-up form, which links to both documents above
  // the Create account button. Sending a half-filled form to the You sheet
  // would lose it, so that link says where it came from.
  const from = (loc.state as { from?: string } | null)?.from ?? "/you";

  return (
    <div className="legal">
      <header className="lghead">
        <button className="lgback" onClick={() => nav(from)} aria-label="Back">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.4" aria-hidden="true"><path d="M15 19l-7-7 7-7" /></svg>
        </button>
        <Link
          className="lgswap"
          to={doc === "privacy" ? "/terms" : "/privacy"}
          state={loc.state}
          replace
        >
          {doc === "privacy" ? "Terms of Service" : "Privacy Policy"}
        </Link>
      </header>

      <article className="lgbody">
        <Prose source={doc === "privacy" ? privacy : terms} />
        <p className="lgdate">Last updated {LAST_UPDATED}.</p>
      </article>
    </div>
  );
}
