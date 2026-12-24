import { useNavigate } from "react-router-dom";
import BackToMap from "../components/BackToMap";
import TonightBoard from "../components/TonightBoard";
import { useFeed } from "../lib/data";
import "./Tonight.css";

/**
 * What is on soon, as a screen of its own.
 *
 * This was a column inside the dragged sheet, reachable by swiping sideways
 * on a grip nobody knew was swipeable. It is the question people open the app
 * with, so it is in the nav bar instead.
 */
export default function Tonight() {
  const nav = useNavigate();
  const feed = useFeed();

  return (
    <div className="tonight">
      <BackToMap />
      <header className="tnhead">
        <h2 className="t-screen">Tonight</h2>
        <p className="t-caption">What's on in the next few days.</p>
      </header>

      {feed.status === "loading" ? (
        <div className="empty">
          <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
          <p className="t-card">Looking around…</p>
        </div>
      ) : feed.status === "error" ? (
        <div className="empty">
          <img src={`${import.meta.env.BASE_URL}brand/kap.png`} alt="" />
          <p className="t-card">Couldn't reach the server</p>
          <p className="t-caption">{feed.message}</p>
        </div>
      ) : (
        // Selecting here hands back to the map, which is where a thing opens.
        <TonightBoard items={feed.items} onSelect={(id) => nav("/", { state: { open: id } })} />
      )}
    </div>
  );
}
