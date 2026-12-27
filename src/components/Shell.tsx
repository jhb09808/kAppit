import { Outlet } from "react-router-dom";
import { useAgeGate } from "../lib/age";
import Nav from "./Nav";
import { useMyStanding } from "../lib/moderation";
import AgeGate from "../screens/AgeGate";
import Suspended from "../screens/Suspended";
import "./Shell.css";

/**
 * The ground every screen sits on, plus the nav bar.
 *
 * The nav was not rendered at all for a while: the dragged sheet was the
 * navigation, and this component was only the backdrop. The sheet is gone, so
 * the bar is back and is the only way between Map, Tonight, Events, Chats and
 * You.
 *
 * It is hidden behind the age gate and the suspension screen on purpose.
 * Those are not places to navigate out of.
 */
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

  const blocked = gate.status === "needed" || !!standing?.suspended;

  return (
    <div className="shell">
      <div className={blocked ? "content nonav" : "content"}>{screen}</div>
      {!blocked && <Nav />}
    </div>
  );
}
