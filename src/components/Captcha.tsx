import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

/**
 * Cloudflare Turnstile on the auth forms.
 *
 * Rate limits in the database make a scripted account worth little. This is
 * the half that stops it being made. Supabase checks the token server-side
 * once Bot and Abuse Protection is turned on for the project, so a client that
 * skips the widget gets refused by the auth endpoint rather than by this file.
 *
 * Inert without VITE_TURNSTILE_SITE_KEY, the same way the OAuth buttons are
 * inert without VITE_AUTH_PROVIDERS: a half-configured captcha that blocks
 * sign-in is worse than none, and local development should not need one.
 */

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? "";
export const captchaOn = SITE_KEY.length > 0;

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
  render: (el: HTMLElement, opts: {
    sitekey: string;
    callback: (token: string) => void;
    "expired-callback"?: () => void;
    "error-callback"?: () => void;
    theme?: string;
    size?: string;
  }) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window { turnstile?: Turnstile }
}

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("captcha failed to load")); };
    document.head.appendChild(s);
  });
  return loading;
}

/** A token is single use: after a failed submit the widget has to be reset. */
export interface CaptchaHandle { reset: () => void }

export default function Captcha({
  onToken, ref,
}: { onToken: (t: string | null) => void; ref?: Ref<CaptchaHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);

  useImperativeHandle(ref, () => ({
    reset: () => {
      if (id.current && window.turnstile) {
        window.turnstile.reset(id.current);
        onToken(null);
      }
    },
  }), [onToken]);

  useEffect(() => {
    if (!captchaOn) return;
    let alive = true;

    load().then(() => {
      if (!alive || !box.current || !window.turnstile || id.current) return;
      id.current = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        callback: (t) => onToken(t),
        "expired-callback": () => onToken(null),
        "error-callback": () => onToken(null),
        theme: "light",
        size: "flexible",
      });
    }).catch(() => {
      // The widget could not load: leave the token null. Supabase refuses the
      // request, which is the right way round. Failing open would make the
      // captcha decorative.
      if (alive) onToken(null);
    });

    return () => {
      alive = false;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [onToken]);

  if (!captchaOn) return null;
  return <div className="captcha" ref={box} />;
}
