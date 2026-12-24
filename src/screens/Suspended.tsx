import { Link } from "react-router-dom";
import { signOut } from "../lib/auth";
import type { Standing } from "../lib/moderation";
import "./SignIn.css";

/**
 * What a suspended person sees instead of the app.
 *
 * They are told the reason. A suspension someone cannot see the grounds for is
 * one they cannot answer, and the terms of service promise they can ask us to
 * look again. Blocking and reporting still work underneath, so somebody
 * suspended after harassing a person can still be reported by them, and a
 * person suspended wrongly can still protect themselves.
 */
export default function Suspended({ standing }: { standing: Standing }) {
  return (
    <div className="signin">
      <div className="sibox">
        <h1 className="t-title">Your account is suspended</h1>
        <p className="t-caption">
          You cannot message anyone, take a seat or host while this is in place.
        </p>

        {standing.reason && (
          <p className="suspreason">{standing.reason}</p>
        )}

        <p className="t-caption agenote">
          If you think this is wrong, email{" "}
          <a href="mailto:kappit.help@gmail.com?subject=Suspension%20appeal">kappit.help@gmail.com</a>{" "}
          and we will look again. Our <Link to="/terms" state={{ from: "/" }}>Terms of Service</Link> explain what we
          act on and how.
        </p>

        <button className="siskip" onClick={() => signOut()}>Sign out</button>
      </div>
    </div>
  );
}
