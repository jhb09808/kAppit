import { useRef, useState } from "react";
import type { PostMedia } from "../lib/types";
import Avatar from "./Avatar";
import { Icon } from "./Icon";
import "./PostComposer.css";

/**
 * Writing a post, as a sheet over home.
 *
 * It was a separate screen, which made the feed look like somewhere you go
 * rather than the bottom of the screen you are already on. The feed lives on
 * home; writing one should not take you off it.
 *
 * Nothing here reaches a server. There is no posts table, so a post lives in
 * the page until it is reloaded, and the sheet says so rather than letting
 * someone write a paragraph and lose it without warning.
 */
export const POST_MAX = 500;

export default function PostComposer({
  name, photoUrl, onClose, onPost,
}: {
  name: string;
  photoUrl: string | null;
  onClose: () => void;
  onPost: (body: string, media: PostMedia[]) => void;
}) {
  const [body, setBody] = useState("");
  const [media, setMedia] = useState<PostMedia[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, 2 - media.length);
    e.target.value = "";
    // Object URLs rather than uploads, because there is nowhere to upload to.
    setMedia((m) => [...m, ...files.map((f) => ({ type: "image" as const, url: URL.createObjectURL(f) }))]);
  };

  const drop = (i: number) => setMedia((m) => {
    URL.revokeObjectURL(m[i].url);
    return m.filter((_, k) => k !== i);
  });

  return (
    <div className="pcompwrap" role="dialog" aria-modal="true" aria-label="Write a post"
         onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pcomp">
        <header className="pcomphead">
          <button type="button" className="pcompx" onClick={onClose}>Cancel</button>
          <h2>New post</h2>
          <button type="button" className="pcomppost" disabled={!body.trim() && media.length === 0}
                  onClick={() => onPost(body.trim(), media)}>Post</button>
        </header>

        <div className="pcompwho">
          <Avatar name={name} photoUrl={photoUrl} size={38} />
          <span>Everyone near you will see this.</span>
        </div>

        <textarea
          className="pcompbox"
          value={body}
          maxLength={POST_MAX}
          autoFocus
          placeholder="What's going on?"
          onChange={(e) => setBody(e.target.value)}
        />

        {media.length > 0 && (
          <div className="pcompmedia">
            {media.map((m, i) => (
              <div key={i} className="pcompthumb">
                <img src={m.url} alt="" />
                <button type="button" aria-label="Remove photo" onClick={() => drop(i)}>×</button>
              </div>
            ))}
          </div>
        )}

        <div className="pcompfoot">
          <button type="button" className="pcompadd" disabled={media.length >= 2}
                  onClick={() => input.current?.click()}>
            <Icon name="plus" size={17} />Photo
          </button>
          <span className="pcompcount">{body.length} / {POST_MAX}</span>
        </div>

        <p className="pcompwarn">
          Posting is not wired to the server yet, so this stays on your screen
          until you reload.
        </p>

        <input ref={input} type="file" accept="image/*" multiple hidden onChange={pick} />
      </div>
    </div>
  );
}
