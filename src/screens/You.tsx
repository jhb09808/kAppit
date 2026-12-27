import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "../components/Avatar";
import GalleryCover from "../components/GalleryCover";
import GalleryEditor from "../components/GalleryEditor";
import NoteEditor from "../components/NoteEditor";
import PhotoCrop, { loadImage } from "../components/PhotoCrop";
import { Icon, PERSON_TYPE_LABEL } from "../components/Icon";
import { useMyPosts, removeMyPost } from "../lib/posts";
import { useUserId } from "../lib/auth";
import { useGallery } from "../lib/gallery";
import { useProfile } from "../lib/profile";
import { removePhoto, uploadPhoto } from "../lib/photo";
import { PROVINCES, fromLine, isProvince } from "../lib/ph";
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
 * One screen for who you are. The switches, the policies and the account sat
 * under it until the gallery landed, and then the things a person opens this
 * screen to change were the things furthest down it. Those moved behind the
 * gear; see screens/Settings.tsx.
 *
 * What is left is ordered the way the profile card reads: photos, your note,
 * your name and where you are from, what you are here for. Then your posts,
 * which are the only part of this screen that grows over time.
 */

const TYPES: PersonType[] = [
  "new_arrival", "friends", "dating", "cook", "student", "ate_kuya", "free_now", "konduktor",
];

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
  const uid = useUserId();
  const gallery = useGallery(uid);
  const [editingPhotos, setEditingPhotos] = useState(false);
  const myPosts = useMyPosts();
  const { profile, photoUrl, setPhotoUrl, loading, live, saveState, save } = useProfile();
  const photo = usePhotoPicker(profile?.displayName ?? "", photoUrl, setPhotoUrl);

  if (loading || !profile) {
    return (
      <div className="settings profile">
        <p className="t-caption prosave">Loading…</p>
      </div>
    );
  }

  const named = profile.displayName.trim().length > 0;
  const sub = [PERSON_TYPE_LABEL[profile.primaryType], fromLine(profile.regionPh, profile.cityPh)]
    .filter(Boolean).join(" · ");

  return (
    <div className="settings profile youpage">

      <GalleryCover photos={gallery.photos} loading={gallery.loading}
                    onEdit={() => setEditingPhotos(true)} />

      <div className="youinner">
      <header className="prohead">
        {photo.button}
        <div className="proid">
          <h1 className="t-title">{named ? profile.displayName : "You"}</h1>
          <p className="t-caption">
            {named ? sub : "Fill this in so kababayan know who's saying hello."}
          </p>
        </div>
        {/* The only way into Settings. It sits in the header rather than at
            the end of a list, so getting to it never means scrolling past
            the photos someone came here to change. */}
        <button className="progear" aria-label="Settings" onClick={() => nav("/settings")}>
          <Icon name="settings" size={21} />
        </button>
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

      {/* The only part of this screen that grows. Posts have no server yet,
          which the empty state says plainly rather than leaving a person to
          wonder where last week's went. */}
      <section>
        <div className="t-label">My posts</div>
        {myPosts.length === 0 ? (
          <p className="t-caption pronote">
            Nothing yet. Write something on Home and it shows up here.
          </p>
        ) : (
          <>
            <p className="t-caption pronote">
              Kept on this phone only. Posts don't reach anyone else yet.
            </p>
            <div className="youposts">
              {myPosts.map((post) => (
                <article key={post.id} className="youpost">
                  <div className="youpbody">
                    <p>{post.body}</p>
                    <div className="youpwhen">{new Date(post.created_at).toLocaleDateString()}</div>
                  </div>
                  {post.media[0] && post.media[0].type === "image" && (
                    <img src={post.media[0].url} alt={post.media[0].alt ?? ""} loading="lazy" />
                  )}
                  <button className="youpdel" aria-label="Delete this post"
                          onClick={() => removeMyPost(post.id)}>×</button>
                </article>
              ))}
            </div>
          </>
        )}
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

      {editingPhotos && (
        <div className="gsheet" onClick={(e) => {
          if (e.target === e.currentTarget) setEditingPhotos(false);
        }}>
          <div className="gsheetbox">
            <h2>Your photos</h2>
            <p className="t-caption">
              Drag them, or use the arrows. The first two show to anyone; the rest
              open when you and someone kapit.
            </p>
            <GalleryEditor photos={gallery.photos} setPhotos={gallery.setPhotos}
                           loading={gallery.loading} />
            <button className="gsheetdone" onClick={() => setEditingPhotos(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
