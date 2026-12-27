import { NavLink } from "react-router-dom";
import { GLYPH, Icon } from "./Icon";
import Avatar from "./Avatar";
import { isUnread, useSocial } from "../lib/social";
import { useMapPrefs } from "../lib/profile";
import "./Nav.css";

/**
 * Five slots with the middle one raised.
 *
 * Three slots put the raised circle between two labels of different widths,
 * so it read as off-centre however it was measured. Two either side is the
 * only arrangement where the middle is actually the middle.
 *
 * The circle goes to the map. The map is what this app is: the thing a
 * person opens it to do, and the one screen the others are arranged around.
 * It carries no label, because it is the one raised, filled shape in the nav
 * and nothing else in the bar looks remotely like it. A label there would
 * also hang below the pill, into the strip where a phone draws its home
 * indicator.
 *
 * Chats sits in an ordinary slot and keeps its unread badge, which is the
 * part that actually has to catch an eye. A count on a labelled slot is a
 * long-settled pattern; it does not need the raised circle to be seen.
 */
export default function Nav() {
  const social = useSocial();
  const map = useMapPrefs();
  const unread = social.threads.filter(isUnread).length;

  const item = (to: string, icon: keyof typeof GLYPH, label: string, badge?: number) => (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => (isActive ? "nv on" : "nv")}>
      <span className="nvicon">
        <Icon name={icon} size={22} />
        {badge ? <span className="nvbadge">{badge > 9 ? "9+" : badge}</span> : null}
      </span>
      <span>{label}</span>
    </NavLink>
  );

  return (
    <nav className="nav">
      {item("/", "home", "Home")}
      {item("/events", "events", "Events")}

      <div className="navmid">
        <NavLink to="/map" className="navmidbtn" aria-label="Map">
          <Icon name="map" size={25} stroke={1.8} />
        </NavLink>
      </div>

      {item("/chats", "plane", "Chats", unread)}

      <NavLink to="/you" className={({ isActive }) => (isActive ? "nv on" : "nv")}>
        <Avatar name={map.name} photoUrl={map.photoUrl} size={23} className="navav" />
        <span>You</span>
      </NavLink>
    </nav>
  );
}
