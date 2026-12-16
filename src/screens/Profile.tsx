import { useNavigate } from "react-router-dom";
import BackToMap from "../components/BackToMap";
import { useProfile } from "../lib/profile";
import { Icon, PERSON_TYPE_LABEL } from "../components/Icon";
import type { PersonType } from "../lib/types";
import "./Settings.css";
import "./Profile.css";

const TYPES: PersonType[] = ["new_arrival", "friends", "dating", "cook", "student", "ate_kuya", "free_now", "konduktor"];

function initials(name: string): string {
  const t = name.trim();
  if (!t) return "?";
  return t.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export default function Profile() {
  const nav = useNavigate();
  const { profile, loading, live, saveState, placed, save } = useProfile();

  if (loading || !profile) {
    return (
      <div className="settings profile">
        <BackToMap />
        <p className="t-caption prosave">Loading your profile…</p>
      </div>
    );
  }

  const named = profile.displayName.trim().length > 0;
  const sub = [PERSON_TYPE_LABEL[profile.primaryType], profile.regionPh.trim()].filter(Boolean).join(" · ");

  return (
    <div className="settings profile">
      <BackToMap />
      <header className="prohead">
        <div className="proav">{initials(profile.displayName)}</div>
        <div className="proid">
          <h1 className="t-title">{named ? profile.displayName : "Your profile"}</h1>
          <p className="t-caption">{named ? sub : "Fill this in so kababayan know who's saying hello."}</p>
        </div>
      </header>

      <section>
        <div className="t-label">About you</div>
        <label className="profld">
          <span>Name</span>
          <input value={profile.displayName} onChange={(e) => save({ displayName: e.target.value })}
                 placeholder="Jerome B." maxLength={40} />
        </label>
        <label className="profld">
          <span>Where you're from <i>in the Philippines</i></span>
          <input value={profile.regionPh} onChange={(e) => save({ regionPh: e.target.value })}
                 placeholder="Camarines Sur" maxLength={40} />
        </label>
        <label className="profld">
          <span>A line about you <i>optional</i></span>
          <textarea rows={2} value={profile.bio} onChange={(e) => save({ bio: e.target.value })}
                    placeholder="Landed in August. Looking for people to watch ball with." maxLength={160} />
        </label>
      </section>

      <section>
        <div className="t-label">What you're here for</div>
        <p className="t-caption pronote">This is the badge on your pin. Pick the one that fits today.</p>
        <div className="protypes">
          {TYPES.map((t) => (
            <button key={t} className={`chip${profile.primaryType === t ? " on" : ""}`}
                    onClick={() => save({ primaryType: t })}>
              <Icon name={t} size={14} stroke={2} />{PERSON_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="t-label">On the map</div>
        <div className="srow">
          <div>
            <div className="sl">Show me on the map</div>
            <div className="sh">{!profile.visible
              ? "You're hidden. You can still see everyone else."
              : placed
                ? "Kababayan nearby can see you. General area only, never exact."
                : "Visible, but not placed yet. Open the map and allow location so your pin has somewhere to go."}</div>
          </div>
          <div className="sr">
            <button role="switch" aria-checked={profile.visible}
                    className={`switch${profile.visible ? " on" : ""}`}
                    onClick={() => save({ visible: !profile.visible })}><i /></button>
          </div>
        </div>
        <div className="srow tap" onClick={() => nav("/settings")}>
          <div>
            <div className="sl">Privacy, blocking and premium</div>
            <div className="sh">All in Settings.</div>
          </div>
          <div className="sr">›</div>
        </div>
      </section>

      <p className="prosave">
        {!live ? "Saved on this device. Sign in and it moves to your account."
          : saveState === "saving" ? "Saving…"
          : saveState === "error" ? "Couldn't save. Check your connection; your changes are still on screen."
          : saveState === "saved" ? "Saved to your account."
          : "Changes save as you type."}
      </p>
    </div>
  );
}
