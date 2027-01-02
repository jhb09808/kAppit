import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useFeed } from "../lib/data";
import { useMapPrefs } from "../lib/profile";
import { useMyNote } from "../lib/note";
import { useUserId } from "../lib/auth";
import { milesBetween } from "../lib/geo";
import { HOME } from "../lib/seed";
import { note as demoNote, posts as seedPosts } from "../lib/seed";
import { hasBackend } from "../lib/supabase";
import type { Event, MapItem, PostMedia, Profile } from "../lib/types";
import Avatar from "../components/Avatar";
import { Icon } from "../components/Icon";
import SearchBar from "../components/SearchBar";
import PostComposer from "../components/PostComposer";
import { addMyPost, useMyPosts } from "../lib/posts";
import "./Home.css";

/**
 * Home: the first thing anyone sees.
 *
 * The map used to be the landing screen, which asked a question before it
 * answered one: here is a map, now work out what to do with it. This answers
 * first. What is on tonight, who is around right now, what people have been
 * saying. The map is still a tap away and is still the thing underneath all
 * of it, but it is no longer the toll gate.
 *
 * Four sections, in the order they are useful: your own note, because a note
 * is the cheapest thing you can do and the one that makes you findable; what
 * is on; who is near; and then the feed, which is the part you scroll when
 * the first three did not give you a reason to leave the house.
 */
export default function Home() {
  const feed = useFeed();
  const nav = useNavigate();
  const map = useMapPrefs();
  const uid = useUserId();
  const { note } = useMyNote(uid);

  const first = (map.name || "kababayan").split(" ")[0];
  const [q, setQ] = useState("");
  const [writing, setWriting] = useState(false);
  /* Your own posts live in a small store on this device, so writing one
     here and then opening You does not lose it. There is still no server
     for them; see lib/posts.ts for why that is deliberate. */
  const mine = useMyPosts();

  /* Home searches everything on home, because home is already a mix: a
     person, an event and a post are all things you might half-remember and
     come back looking for. Each section filters itself, so an empty one
     simply does not draw. */
  const match = (...parts: (string | null | undefined)[]) =>
    !q.trim() || parts.filter(Boolean).join(" ").toLowerCase().includes(q.trim().toLowerCase());

  const items: MapItem[] = feed.status === "ready" ? feed.items : [];
  const people = items.filter((i): i is MapItem & { kind: "person"; data: Profile } => i.kind === "person");
  const events = items.filter((i): i is MapItem & { kind: "event"; data: Event } => i.kind === "event");

  /* Home does not ask for your location: that prompt belongs on the map,
     where the answer visibly changes something. Distances here are from the
     same default the map starts at, so they are honest about being rough and
     nobody is asked for a permission to read a list. */
  const here = { lng: HOME[0], lat: HOME[1] };
  const near = [...people]
    .filter((p) => match(p.data.display_name, p.data.region_ph, p.data.city_ph, p.data.bio))
    .sort((a, b) => milesBetween(a, here) - milesBetween(b, here))
    .slice(0, 10);
  const soon = [...events]
    .filter((e) => new Date(e.data.starts_at).getTime() > Date.now() - 3_600_000)
    .sort((a, b) => +new Date(a.data.starts_at) - +new Date(b.data.starts_at))
    .filter((e) => match(e.data.title, e.data.host?.display_name, e.data.venue))
    .slice(0, 6);

  // Posts have no write path yet, so the feed is still the seed. The rest of
  // this screen is live wherever the server is.
  /* Seed posts only stand in when there is no database. With one connected
     they were still being listed, and their author ids belong to the seed
     people rather than to anyone real, so every one of them rendered as
     "Someone" above borrowed text. */
  const posts = [...mine, ...(hasBackend ? [] : seedPosts)]
    .filter((p) => match(p.body))
    .slice(0, 8);

  const open = (id: string) => nav("/map", { state: { open: id } });

  return (
    <div className="home">
      <header className="hmhead">
        <div>
          <h1 className="t-screen">Kumusta, {first}</h1>
          <p className="t-caption">
            {feed.status === "loading" ? "Looking around…"
              : near.length ? `${near.length} kababayan near you today.`
              : "Nobody on the map near you yet."}
          </p>
        </div>
        <Link to="/you" className="hmme" aria-label="You">
          <Avatar name={map.name} photoUrl={map.photoUrl} size={42} />
        </Link>
      </header>

      <div className="hmsearch">
        <SearchBar value={q} onChange={setQ}
                   placeholder="Search people, events, posts" />
      </div>

      {/* A note is the one thing you can do in five seconds that makes other
          people able to find you, so it is asked for first. */}
      {q.trim() && soon.length === 0 && near.length === 0 && posts.length === 0 && (
        <p className="srchnone">Nothing here matches &ldquo;{q.trim()}&rdquo;.</p>
      )}

      {!q.trim() && !note && (
        <Link to="/you" className="hmnote">
          <p>What are you up to today?</p>
          <span>Add a note</span>
        </Link>
      )}

      {soon.length > 0 && (
        <section className="hmsec">
          <div className="hmsechead">
            <h2>On soon</h2>
            <Link to="/events">See all</Link>
          </div>
          <div className="hmrail">
            {soon.map((e) => (
              <button key={e.data.id} type="button" className="hmcard" onClick={() => open(e.data.id)}>
                <span className="hmcicon"><Icon name={e.data.category} size={22} /></span>
                <span className="hmcbody">
                  <span className="hmctime">
                    {new Date(e.data.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    {" · "}{milesBetween(e, here).toFixed(1)} mi
                  </span>
                  <span className="hmctitle">{e.data.title}</span>
                  <span className="hmcmeta">
                    {e.data.host?.display_name ?? "Someone"}
                    {e.data.seats_total != null && ` · ${e.data.seats_total - e.data.seats_taken} of ${e.data.seats_total} seats`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {near.length > 0 && (
        <section className="hmsec">
          <div className="hmsechead">
            <h2>Near you now</h2>
            <Link to="/map">Map</Link>
          </div>
          <div className="hmpeople">
            {near.map((p) => {
              const n = hasBackend ? null : demoNote(p.data.id);
              return (
                <button key={p.data.id} type="button" className="hmperson" onClick={() => open(p.data.id)}>
                  {/* The ring means "this one has a note", so it is only on
                      the ones that do. On everybody it would mean nothing. */}
                  <span className={n ? "hmpav on" : "hmpav"}>
                    <Avatar name={p.data.display_name} photoUrl={p.data.photo_url} size={62} />
                  </span>
                  <span className="hmpname">{p.data.display_name}</span>
                  <span className="hmpnote">{n ?? `${milesBetween(p, here).toFixed(1)} mi`}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Not gated on there being posts. The composer lives in here, so
          hiding the section when the feed is empty took away the only way to
          write the first one, which is exactly the moment somebody needs it.
          A search with no matches still hides it, because then the section
          is answering a question rather than inviting anything. */}
      {(!q.trim() || posts.length > 0) && (
      <section className="hmsec">
        <div className="hmsechead"><h2>From kababayan near you</h2></div>

        {/* Posting has no write path yet: this opens the feed screen, which
            still keeps a new post in memory only. Wiring it to the database
            is its own piece of work, with a table, a rate limit and the same
            reporting the rest of the app has. */}
        {!q.trim() && (
        <button type="button" className="hmcompose" onClick={() => setWriting(true)}>
          <Avatar name={map.name} photoUrl={map.photoUrl} size={34} />
          <span className="hmctext">Share something with kababayan near you</span>
          <span className="hmcbtn" aria-hidden="true"><Icon name="plus" size={18} /></span>
        </button>
        )}

        {posts.length === 0 && !q.trim() && (
          <p className="hmempty">Nobody has posted near you yet. Be the first.</p>
        )}

        {posts.map((p) => {
          const author = people.find((x) => x.data.id === p.author_id)?.data;
          return (
            <article key={p.id} className="hmpost">
              <div className="hmphead">
                <Avatar name={author?.display_name ?? "Someone"} photoUrl={author?.photo_url ?? null} size={36} />
                <div>
                  <div className="hmpwho">{author?.display_name ?? "Someone"}</div>
                  <div className="hmpwhen">{ago(p.created_at)}</div>
                </div>
              </div>
              <p className="hmptext">{p.body}</p>
              {p.media.length > 0 && (
                <div className={p.media.length > 1 ? "hmpmedia pair" : "hmpmedia"}>
                  {p.media.slice(0, 2).map((m, i) => (
                    m.type === "video"
                      ? <video key={i} src={m.url} poster={m.poster} controls playsInline />
                      : <img key={i} src={m.url} alt={m.alt ?? ""} loading="lazy" />
                  ))}
                </div>
              )}
              <div className="hmpfoot">
                <span>{p.kapit_count} kapits</span>
                <span>{p.reply_count} comments</span>
              </div>
            </article>
          );
        })}
      </section>
      )}
      {writing && (
        <PostComposer
          name={map.name}
          photoUrl={map.photoUrl}
          onClose={() => setWriting(false)}
          onPost={(body: string, media: PostMedia[]) => {
            addMyPost(uid ?? "me", body, media);
            setWriting(false);
          }}
        />
      )}
    </div>
  );
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}
