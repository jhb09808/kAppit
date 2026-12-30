const KEY = "kappit.onboarded.v1";

/**
 * Whether this device has been through the first run.
 *
 * Device-local on purpose, and separate from the boot splash's own key. The
 * splash is about this launch; this is about whether the person has ever seen
 * the opening. Someone signed in on a second phone should still get it.
 *
 * A browser that refuses storage is treated as having seen it, so a private
 * window does not replay the film on every navigation.
 */
export function hasOnboarded(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true;
  }
}

export function markOnboarded() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* nothing to do: the gate above already fails open */
  }
}

const INTRO = "kappit.intro.v1";

/**
 * Whether Kap has already given his introduction and the person has reached
 * the account step.
 *
 * Separate from hasOnboarded because of OAuth. Continuing with Google leaves
 * the app entirely and comes back through a redirect, by which time every
 * piece of React state is gone. Without this the person would land back at
 * the start and watch the film a second time before being asked to sign in
 * to an account they just created. With it they come back to the questions.
 */
export function introDone(): boolean {
  try {
    return localStorage.getItem(INTRO) !== null;
  } catch {
    return false;
  }
}

export function markIntroDone() {
  try {
    localStorage.setItem(INTRO, "1");
  } catch {
    /* the film plays again, which is the worse outcome but not a broken one */
  }
}
