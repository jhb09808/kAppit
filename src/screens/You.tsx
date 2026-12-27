import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import BackToMap from "../components/BackToMap";
import Avatar from "../components/Avatar";
import GalleryEditor from "../components/GalleryEditor";
import NoteEditor from "../components/NoteEditor";
import PhotoCrop, { loadImage } from "../components/PhotoCrop";
import { Icon, PERSON_TYPE_LABEL } from "../components/Icon";
import { useAuth, signOut, useUserId } from "../lib/auth";
import { useProfile } from "../lib/profile";
import { removePhoto, uploadPhoto } from "../lib/photo";
import { useBlocks } from "../lib/safety";
import { PROVINCES, fromLine, isProvince } from "../lib/ph";
import { useSettings } from "../lib/settings";
import { hasBackend } from "../lib/supabase";
import type { PersonType } from "../lib/types";
import "./Settings.css";
import "./Profile.css";

/**
 * You.
 *
 * Profile and Settings were two screens with a hop between them, and the hop
 * was in both directions: Settings had a row that went to the profile, the
 * profile had a row that went back to Settings for "privacy, blocking and
 * premium". Worse, "Show me on the map" lived on both, which is two controls
 * for one fact.
 *
 * One screen, one order: who you are, what you are here for, who can see you,
 * then the things you touch once.
 */

const TYPES: PersonType[] = [
  "new_arrival", "friends", "dating", "cook", "student", "ate_kuya", "free_now", "konduktor",
];

function Row({ label, hint, right, onClick }: {
  label: string; hint?: string; right?: React.ReactNode; onClick?: () => void;
}) {
  return (
    <div className={`srow${onClick ? " tap" : ""}`} onClick={onClick}>
      <div><div className="sl">{label}</div>{hint && <div className="sh">{hint}</div>}</div>
      <div className="sr">{right ?? (onClick ? "›" : null)}</div>
    </div>
  );
}

function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} className={`switch${on ? " on" : ""}`}
            onClick={() => onChange(!on)}><i /></button>
  );
}

/**
 * The picker, as two elements and a sheet rather than one component.
 *
 * The circle belongs in the header beside the name; the line of text belongs
 * under it. Returning both from one component put the text inside the flex
 * header, which left the title about 140px wide on a phone.
 */
function usePhotoPicker(name: string, url: string | null, onChange: (u: string | null) => void) {
  const uid = useUserId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // The picked image, waiting to be positioned. Held as a bitmap rather than a
  // File so the crop sheet never has to decode it a second time.
  const [pending, setPending] = useState<ImageBitmap | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
    finally { setBusy(false); }
  };

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Clearing the input means picking the same file twice still fires.
    e.target.value = "";
    if (!file || !uid) return;
    setErr(null);
    loadImage(file).then(setPending).catch((x: Error) => setErr(x.message));
  };

  const close = () => { pending?.close(); setPending(null); };

  const button = (
    <button
      className="prophoto" disabled={busy || !uid}
      aria-label={url ? "Change your photo" : "Add a photo"}
      onClick={() => input.current?.click()}
    >
      <Avatar name={name} photoUrl={url} size={64} className="proav" />
      <span className="prophotobadge" aria-hidden="true">
        {busy ? "…" : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.2"><path d="M3 8h3l2-2.5h8L18 8h3v12H3z" /><circle cx="12" cy="13" r="3.4" /></svg>
        )}
      </span>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp"
             onChange={pick} hidden />
    </button>
  );

  const note =
    err ? <p className="sierror prophotonote">{err}</p>
    : !uid ? <p className="t-caption prophotonote">Sign in to add a photo.</p>
    : busy ? <p className="t-caption prophotonote">Uploading…</p>
    : !url ? <p className="t-caption prophotonote">Tap the circle to add a photo.</p>
    : (
      <p className="prophotonote">
        <button className="profoto-remove"
                onClick={() => void run(async () => { await removePhoto(uid); onChange(null); })}>
          Remove photo
        </button>
      </p>
    );

  const sheet = pending && (
    <PhotoCrop
      bitmap={pending}
      busy={busy}
      onCancel={close}
      onConfirm={(blob) => {
        void run(async () => {
          onChange(await uploadPhoto(uid!, blob));
          close();
        });
      }}
    />
  );

  return { button, note, sheet };
}

export default function You() {
  const nav = useNavigate();
  const auth = useAuth();
  const blocks = useBlocks();
  const { settings } = useSettings();
  const { profile, photoUrl, setPhotoUrl, loading, live, saveState, placed, save } = useProfile();
  const photo = usePhotoPicker(profile?.displayName ?? "", photoUrl, setPhotoUrl);

  if (loading || !profile) {
    return (
      <div className="settings profile">
        <BackToMap />
        <p className="t-caption prosave">Loading…</p>
      </div>
    );
  }

  const named = profile.displayName.trim().length > 0;
  const sub = [PERSON_TYPE_LABEL[profile.primaryType], fromLine(profile.regionPh, profile.cityPh)]
    .filter(Boolean).join(" · ");

  // Live, the blocked list comes from the database; on the demo build there is
  // only the count the device store kept.
  const blockedCount = blocks.live ? blocks.people.length : settings.blocked.length;

  return (
    <div className="settings profile">
      <BackToMap />

      <header className="prohead">
        {photo.button}
        <div className="proid">
          <h1 className="t-title">{named ? profile.displayName : "You"}</h1>
          <p className="t-caption">
            {named ? sub : "Fill this in so kababayan know who's saying hello."}
          </p>
        </div>
      </header>
      {photo.note}
      {photo.sheet}

      <div className="seccols">
      <section>
        <div className="t-label">Your note</div>
        <NoteEditor />
      </section>

      <section>
        <div className="t-label">About you</div>
        <label className="profld">
          <span>Name</span>
          <input value={profile.displayName} onChange={(e) => save({ displayName: e.target.value })}
                 placeholder="Jerome B." maxLength={40} />
        </label>
        <label className="profld">
          <span>Province <i>in the Philippines</i></span>
          <select value={profile.regionPh} onChange={(e) => save({ regionPh: e.target.value })}>
            <option value="">Pick a province</option>
            {/* Typed before the list existed, so it is not on it. Shown rather
                than dropped, because losing what someone wrote about where
                they are from is worse than an odd entry in a menu. */}
            {profile.regionPh && !isProvince(profile.regionPh) && (
              <option value={profile.regionPh}>{profile.regionPh}</option>
            )}
            {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="profld">
          <span>City or town <i>optional</i></span>
          <input value={profile.cityPh} onChange={(e) => save({ cityPh: e.target.value })}
                 placeholder="Pili" maxLength={40} />
        </label>
        <label className="profld">
          <span>A line about you <i>optional</i></span>
          <textarea rows={2} value={profile.bio} onChange={(e) => save({ bio: e.target.value })}
                    placeholder="Landed in August. Looking for people to watch ball with." maxLength={300} />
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
        <div className="t-label">Your photos</div>
        <GalleryEditor />
      </section>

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
