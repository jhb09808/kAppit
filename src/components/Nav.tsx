import { NavLink } from "react-router-dom";
import { Icon, Mark } from "./Icon";
import "./Nav.css";

/**
 * Bottom bar on phone, left rail on desktop.
 *
 * The bar was hidden for a while and the dragged sheet was the navigation: a
 * grip you pulled up for depth and sideways for section. It is back, because
 * a destination you reach by a gesture is a destination most people never
 * reach. Feed is not in it: nothing routes there yet.
 */
export default function Nav() {
  const item = (to: string, icon: Parameters<typeof Icon>[0]["name"], label: string) => (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => `nv${isActive ? " active" : ""}`}>
      <Icon name={icon} size={22} stroke={1.7} />{label}
    </NavLink>
  );
  return (
    <nav className="nav">
      <div className="brandmark"><Mark size={40} /></div>
      {item("/", "map", "Map")}
      {item("/tonight", "free_now", "Tonight")}
      {item("/events", "events", "Events")}
      {item("/chats", "chat", "Chats")}
      {item("/you", "you", "You")}
    </nav>
  );
}
