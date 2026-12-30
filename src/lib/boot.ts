const KEY = "kappit.booted.v1";

let release: () => void;

/**
 * Resolves when the splash has actually gone.
 *
 * React mounts underneath the splash, so anything that starts on mount starts
 * behind it. The opening film did exactly that and was several beats in by
 * the time anyone could see it. Whatever plays first waits on this.
 */
export const splashGone = new Promise<void>((r) => {
  release = r;
});

/**
 * Takes down the static splash that index.html paints.
 *
 * That splash exists because the browser draws it before a line of JavaScript
 * parses. Between the operating system's own launch screen going away and
 * React mounting there is otherwise nothing but an empty page, and on a cheap
 * phone over slow data that gap is long enough to see.
 *
 * On a first run the logo is held for three seconds on purpose: it is the one
 * time it is worth looking at, and it is the opening of a sequence rather
 * than a progress indicator. Every run after that it goes the instant React
 * is up, because a brand beat that has already landed is just a toll.
 */
export function dismissBoot() {
  const el = document.getElementById("boot");
  if (!el) return release();

  let first = false;
  try {
    first = localStorage.getItem(KEY) === null;
    localStorage.setItem(KEY, "1");
  } catch {
    /* private mode: treat it as a return visit rather than holding every time */
  }

  window.setTimeout(() => {
    el.classList.add("gone");
    release();                         /* the fade is the handover, not the removal */
    window.setTimeout(() => el.remove(), 450);
  }, first ? 3000 : 0);
}
