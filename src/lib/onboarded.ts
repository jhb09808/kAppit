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
/**
 * Whether THIS person has been through the onboarding, not whether this
 * browser has.
 *
 * Storing a bare flag was wrong the moment accounts became real: it said the
 * device was done, so a new account on a browser that had already seen the
 * flow went straight to Home with an empty profile and never met Kap. The
 * same mistake in reverse would send a returning person through it again on
 * a second device, which the account id also prevents.
 *
 * Signed out, the key is "guest", so a visitor who has already watched the
 * film is not shown it on every visit; signing in afterwards no longer
 * matches and the questions are due, which is right, because a new account
 * has an empty profile whatever this browser has seen.
 */
export function hasOnboarded(userId: string | null): boolean {
  try {
    return localStorage.getItem(KEY) === (userId ?? "guest");
  } catch {
    /* Storage refused: better to let somebody in than to trap them in an
       onboarding they cannot get past. */
    return true;
  }
}

export function markOnboarded(userId: string | null) {
  try {
    localStorage.setItem(KEY, userId ?? "guest");
  } catch {
    /* Nothing to be done; they see the film again next time. */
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
