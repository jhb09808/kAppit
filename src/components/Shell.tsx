import { Outlet } from "react-router-dom";
import { useAgeGate } from "../lib/age";
import AgeGate from "../screens/AgeGate";
import "./Shell.css";

/** No tab bar. The handrail is the navigation; this is just the ground it sits on. */
export default function Shell() {
  const gate = useAgeGate();

  // While the check is in flight the app renders as normal rather than
  // flashing a blank screen on every load. Nothing is riding on that: an
  // account that has not answered is refused by the database, so the screen
  // below is the prompt, not the lock.
  return (
    <div className="shell">
      <div className="content">
        {gate.status === "needed" ? <AgeGate onDone={gate.refresh} /> : <Outlet />}
      </div>
    </div>
  );
}
