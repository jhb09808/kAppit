import { useNavigate } from "react-router-dom";

/**
 * Every full screen needs one of these. The nav bar is back, so this is a
 * convenience rather than the only exit, but a screen you can only leave by
 * aiming at a 48px icon is still worse than one with a way out at the top.
 */
export default function BackToMap({ label = "Map" }: { label?: string }) {
  const nav = useNavigate();
  return (
    <button className="backmap" onClick={() => nav("/map")}>
      <span aria-hidden="true">←</span> {label}
    </button>
  );
}
