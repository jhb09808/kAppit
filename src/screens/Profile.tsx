import { useNavigate } from "react-router-dom";
import BackToMap from "../components/BackToMap";
import { useSettings } from "../lib/settings";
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
  const { settings, update } = useSettings();
  const named = settings.displayName.trim().length > 0;
  const sub = [PERSON_TYPE_LABEL[settings.primaryType], settings.regionPh.trim()].filter(Boolean).join(" · ");

  return (
    <div className="settings profile">
      <BackToMap />
      <header className="prohead">
        <div className="proav">{initials(settings.displayName)}</div>
        <div className="proid">
          <h1 className="t-title">{named ? settings.displayName : "Your profile"}</h1>
          <p className="t-caption">{named ? sub : "Fill this in so kababayan know who's saying hello."}</p>
        </div>
      </header>

      <section>
        <div className="t-label">About you</div>
        <label className="profld">
          <span>Name</span>
          <input value={settings.displayName} onChange={(e) => update({ displayName: e.target.value })}
                 placeholder="Jerome B." maxLength={40} />
        </label>
        <label className="profld">
          <span>Where you're from <i>in the Philippines</i></span>
          <input value={settings.regionPh} onChange={(e) => update({ regionPh: e.target.value })}
                 placeholder="Camarines Sur" maxLength={40} />
        </label>
        <label className="profld">
          <span>A line about you <i>optional</i></span>
          <textarea rows={2} value={settings.bio} onChange={(e) => update({ bio: e.target.value })}
                    placeholder="Landed in August. Looking for people to watch ball with." maxLength={160} />
        </label>
      </section>

      <section>
        <div className="t-label">What you're here for</div>
        <p className="t-caption pronote">This is the badge on your pin. Pick the one that fits today.</p>
        <div className="protypes">
          {TYPES.map((t) => (
            <button key={t} className={`chip${settings.primaryType === t ? " on" : ""}`}
                    onClick={() => update({ primaryType: t })}>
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
            <div className="sh">{settings.visible
              ? "Kababayan nearby can see you. General area only, never exact."
              : "You're hidden. You can still see everyone else."}</div>
          </div>
          <div className="sr">
            <button role="switch" aria-checked={settings.visible}
                    className={`switch${settings.visible ? " on" : ""}`}
                    onClick={() => update({ visible: !settings.visible, askedVisibility: true })}><i /></button>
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

      <p className="prosave">Saved on this device. Your profile moves to your account once sign-in lands.</p>
    </div>
  );
}
