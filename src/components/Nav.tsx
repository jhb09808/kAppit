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
 * The circle goes to Chats because it is the only part of the app that is
 * waiting on a reply from you. It carries no label: it is the one raised,
 * filled shape in the nav, and what a person needs from it is not "this is
 * Chats" but "three are waiting", which the badge says louder than a word
 * would. A label there would also hang below the pill, into the strip where
 * a phone draws its home indicator.
 */
export default function Nav() {
  const social = useSocial();
  const map = useMapPrefs();
  const unread = social.threads.filter(isUnread).length;

  const item = (to: string, icon: keyof typeof GLYPH, label: string) => (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => (isActive ? "nv on" : "nv")}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </NavLink>
  );

  return (
    <nav className="nav">
      {item("/", "home", "Home")}
      {item("/events", "events", "Events")}

      <div className="navmid">
        <NavLink to="/chats" className="navmidbtn" aria-label="Chats">
          {/* A paper plane: sending, not a speech bubble. */}
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21.5 2.5 11 13" />
            <path d="M21.5 2.5 15 21.5l-4-8.5-8.5-4 19-6.5z" />
          </svg>
        </NavLink>
        {unread > 0 && <span className="navbadge">{unread > 9 ? "9+" : unread}</span>}
      </div>

      {item("/map", "map", "Map")}

      <NavLink to="/you" className={({ isActive }) => (isActive ? "nv on" : "nv")}>
        <Avatar name={map.name} photoUrl={map.photoUrl} size={23} className="navav" />
        <span>You</span>
      </NavLink>
    </nav>
  );
}
