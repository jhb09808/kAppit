import { Outlet } from "react-router-dom";
import "./Shell.css";

/** No tab bar. The handrail is the navigation; this is just the ground it sits on. */
export default function Shell() {
  return (
    <div className="shell">
      <div className="content"><Outlet /></div>
    </div>
  );
}
