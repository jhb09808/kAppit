import { useNavigate } from "react-router-dom";
import type { Stop } from "./Handrail";

/**
 * Every full screen needs one of these. The tab bar used to be the way out;
 * without it, a screen with no exit is a trap.
 */
export default function BackToMap({ stop, label = "Map" }: { stop?: Stop; label?: string }) {
  const nav = useNavigate();
  return (
    <button className="backmap" onClick={() => nav("/", stop ? { state: { stop } } : undefined)}>
      <span aria-hidden="true">←</span> {label}
    </button>
  );
}
