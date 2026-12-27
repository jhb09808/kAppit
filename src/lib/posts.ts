import { useEffect, useState } from "react";
import type { Post, PostMedia } from "./types";

/**
 * Posts you have written, on this device.
 *
 * There is no posts table yet. Two questions decide its shape and neither is
 * answered: who a post reaches (everyone in your map radius, your kapits, or
 * your choice each time) and whether anyone can post or only someone with at
 * least one accepted kapit. Guessing either would mean building a write path
 * and a read policy that are likely wrong, and policies are the expensive
 * thing to undo.
 *
 * So this is deliberately small: your own posts, kept in this browser, so
 * that writing one on Home and then opening You does not lose it. Nobody
 * else can see these and they do not leave the device. Every screen that
 * shows them says so. When the two questions are answered this file is
 * replaced by a table, and the shape below is already the row shape.
 */

const KEY = "kappit.posts.mine.v1";

/* Storage can be unavailable or full, and a thrown write here would take the
   composer down with it. A post that fails to persist is still on screen. */
function read(): Post[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Post[]) : [];
  } catch { return []; }
}

function write(posts: Post[]) {
  try { localStorage.setItem(KEY, JSON.stringify(posts)); } catch { /* full or blocked */ }
}

/* One source of truth in the tab, so Home and You cannot disagree about what
   you have written. Components subscribe; the store notifies on change. */
let cache: Post[] | null = null;
const listeners = new Set<(posts: Post[]) => void>();

function current(): Post[] {
  if (cache === null) cache = read();
  return cache;
}

function publish(next: Post[]) {
  cache = next;
  write(next);
  listeners.forEach((fn) => fn(next));
}

export function addMyPost(authorId: string, body: string, media: PostMedia[]): Post {
  const post: Post = {
    id: `local-${Date.now()}`,
    author_id: authorId,
    body,
    media,
    link: null,
    event_id: null,
    business_id: null,
    kapit_count: 0,
    reply_count: 0,
    created_at: new Date().toISOString(),
  };
  publish([post, ...current()]);
  return post;
}

export function removeMyPost(id: string) {
  publish(current().filter((p) => p.id !== id));
}

export function useMyPosts(): Post[] {
  const [posts, setPosts] = useState<Post[]>(current);
  useEffect(() => {
    listeners.add(setPosts);
    setPosts(current());
    return () => { listeners.delete(setPosts); };
  }, []);
  return posts;
}
