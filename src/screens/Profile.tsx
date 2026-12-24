import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import BackToMap from "../components/BackToMap";
import Avatar from "../components/Avatar";
import PhotoCrop, { loadImage } from "../components/PhotoCrop";
import { useProfile } from "../lib/profile";
import { useUserId } from "../lib/auth";
import { removePhoto, uploadPhoto } from "../lib/photo";
import { Icon, PERSON_TYPE_LABEL } from "../components/Icon";
import type { PersonType } from "../lib/types";
import "./Settings.css";
import "./Profile.css";

const TYPES: PersonType[] = ["new_arrival", "friends", "dating", "cook", "student", "ate_kuya", "free_now", "konduktor"];

/**
 * The picker, as two elements rather than one component.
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

  const button = (
    <button
      className="prophoto" disabled={busy || !uid}
      aria-label={url ? "Change your photo" : "Add a photo"}
      onClick={() => input.current?.click()}
    >
      <Avatar name={name} photoUrl={url} size={64} className="proav" />
      <span className="prophotobadge" aria-hidden="true">
        {busy ? "\u2026" : (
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
    : busy ? <p className="t-caption prophotonote">Uploading\u2026</p>
    : !url ? <p className="t-caption prophotonote">Tap the circle to add a photo.</p>
    : (
      <p className="prophotonote">
        <button className="profoto-remove"
                onClick={() => void run(async () => { await removePhoto(uid); onChange(null); })}>
          Remove photo
        </button>
      </p>
    );

  return { button, note, sheet };
}

export default function Profile() {
  const nav = useNavigate();
  const { profile, photoUrl, setPhotoUrl, loading, live, saveState, placed, save } = useProfile();
  const photo = usePhotoPicker(profile?.displayName ?? "", photoUrl, setPhotoUrl);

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
        {photo.button}
        <div className="proid">
          <h1 className="t-title">{named ? profile.displayName : "Your profile"}</h1>
          <p className="t-caption">{named ? sub : "Fill this in so kababayan know who's saying hello."}</p>
        </div>
      </header>
      {photo.note}
      {photo.sheet}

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
