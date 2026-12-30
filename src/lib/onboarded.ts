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
