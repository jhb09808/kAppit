import { useNavigate } from "react-router-dom";
import { Row, Switch } from "../components/Row";
import { useAuth, signOut } from "../lib/auth";
import { useProfile } from "../lib/profile";
import { useBlocks } from "../lib/safety";
import { useSettings } from "../lib/settings";
import { hasBackend } from "../lib/supabase";
import "./Settings.css";
import "./Profile.css";

/**
 * Settings.
 *
 * You and Settings were one screen, which was right while the screen was
 * short. It stopped being right once the gallery landed: a person opening
 * You to change their photos had to scroll past account deletion to get
 * there, and the things they came for were the things furthest down.
 *
 * The line is who the screen is for. You is the part other people see, so it
 * is yours to arrange and worth opening often. This is the part nobody else
 * sees: the switches, the policies and the account, touched once and then
 * left alone. The gear is the only way in, and back is always You.
 */
export default function Settings() {
  const nav = useNavigate();
  const auth = useAuth();
  const blocks = useBlocks();
  const { settings } = useSettings();
  const { profile, loading, live, saveState, placed, save } = useProfile();

  if (loading || !profile) {
    return (
      <div className="settings profile">
        <p className="t-caption prosave">Loading…</p>
      </div>
    );
  }

  const blockedCount = blocks.live ? blocks.people.length : settings.blocked.length;

  return (
    <div className="settings profile">

      <header className="sethead">
        <button className="back" onClick={() => nav("/you")}>← Back to you</button>
        <h1 className="t-title">Settings</h1>
      </header>

      <div className="seccols">
      <section>
        <div className="t-label">Who can see you</div>
        {/* One switch for one fact. This lived on both screens before, so a
            person could turn themselves on in one place and still read
            "you're hidden" in the other. */}
        <Row
          label="Show me on the map"
          hint={!profile.visible
            ? "You're hidden. You can still see everyone else."
            : placed
              ? "Kababayan nearby can see you. General area only, never exact."
              : "Visible, but not placed yet. Open the map and allow location so your pin has somewhere to go."}
          right={<Switch on={profile.visible} onChange={(v) => save({ visible: v })} />}
        />
        <Row
          label="Open to friends"
          right={<Switch on={profile.openToFriends} onChange={(v) => save({ openToFriends: v })} />}
        />
        <Row
          label="Open to dating"
          hint="Only people who also turn this on can see it. Off by default."
          right={<Switch on={profile.openToDating} onChange={(v) => save({ openToDating: v })} />}
        />
      </section>

      <section>
        <div className="t-label">Privacy</div>
        <Row label="Location" hint="Your exact position never leaves the server. The map shows an area 200–400 m off, and widening that setting moves the pin in a different direction too." />
        <Row label="Addresses" hint="A host's address is shared only after they confirm you. Yours works the same way." />
        <Row
          label="Blocked people"
          hint={blockedCount ? `${blockedCount} ${blockedCount === 1 ? "person" : "people"}.` : "Nobody blocked."}
          onClick={() => nav("/settings/blocked")}
        />
      </section>

      <section>
        <div className="t-label">Legal</div>
        <Row label="Privacy policy" onClick={() => nav("/privacy")} />
        <Row label="Terms of service" onClick={() => nav("/terms")} />
      </section>

      <section>
        <div className="t-label">Account</div>
        {hasBackend && auth.status === "in"
          ? <Row label="Signed in" hint={auth.session.user.email ?? "Signed in"}
                 right={<button className="btn btn-outline btn-sm" onClick={() => { void signOut(); }}>Sign out</button>} />
          : <Row label="Sign in" hint="You need an account to kapit, take a seat, or message."
                 onClick={() => nav("/signin")} />}
        {/* No button yet, and the privacy policy must not claim one. Deletion
            is a right, not necessarily a tap: by email until it is built. */}
        <Row
          label="Delete account"
          hint="Email us and we remove your profile, messages and events within 30 days."
          onClick={() => { window.location.href = "mailto:kappit.help@gmail.com?subject=Delete%20my%20kAppit%20account"; }}
        />
      </section>
      </div>

      <p className="prosave">
        {!live ? "Saved on this device. Sign in and it moves to your account."
          : saveState === "saving" ? "Saving…"
          : saveState === "error" ? "Couldn't save. Check your connection; your changes are still on screen."
          : saveState === "saved" ? "Saved to your account."
          : "Changes save as you type."}
      </p>

      <p className="ver">kAppit · v0.1 · <i>kapit lang</i></p>
    </div>
  );
}
