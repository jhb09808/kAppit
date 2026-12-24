import { Outlet } from "react-router-dom";
import { useAgeGate } from "../lib/age";
import { useMyStanding } from "../lib/moderation";
import AgeGate from "../screens/AgeGate";
import Suspended from "../screens/Suspended";
import "./Shell.css";

/** No tab bar. The handrail is the navigation; this is just the ground it sits on. */
export default function Shell() {
  const gate = useAgeGate();
  const standing = useMyStanding();

  // The age gate comes first: someone who has not answered has no standing to
  // report on either way.
  //
  // While either check is in flight the app renders as normal rather than
  // flashing a blank screen on every load. Nothing rides on that: the database
  // refuses the writes in both cases, so these screens are the explanation,
  // not the lock.
  const screen =
    gate.status === "needed" ? <AgeGate onDone={gate.refresh} />
    : standing?.suspended ? <Suspended standing={standing} />
    : <Outlet />;

  return (
    <div className="shell">
      <div className="content">{screen}</div>
    </div>
  );
}
