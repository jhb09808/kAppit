import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { hasBackend, supabase } from "./supabase";

/**
 * Session state.
 *
 * Browsing kAppit signed out is deliberate: the map, people and events are
 * readable by anon, so someone can look before they commit. Everything that
 * touches another person — kapit, a seat, a message — needs auth.uid(), so the
 * database refuses it anyway. The UI asks first rather than letting the request
 * fail silently.
 */

export type AuthState =
  | { status: "loading" }
  | { status: "out" }
  | { status: "in"; session: Session };

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(() =>
    supabase ? { status: "loading" } : { status: "out" });

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setState(data.session ? { status: "in", session: data.session } : { status: "out" });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setState(session ? { status: "in", session } : { status: "out" });
    });

    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  return state;
}

/** The signed-in user's id, or null. This is what the schema calls auth.uid(). */
export function useUserId(): string | null {
  const a = useAuth();
  return a.status === "in" ? a.session.user.id : null;
}

export type OAuthProvider = "google" | "facebook" | "apple";

export const PROVIDER_LABEL: Record<OAuthProvider, string> = {
  google: "Continue with Google",
  facebook: "Continue with Facebook",
  apple: "Continue with Apple",
};

/**
 * Which OAuth buttons to show. Supabase has no client API for "which providers
 * are enabled", and a button for a provider you haven't configured just throws
 * at the end of a redirect, which is a terrible first impression. So the list is
 * declared in the env file, and a provider appears here the day you turn it on
 * in the Supabase dashboard and add it to VITE_AUTH_PROVIDERS.
 */
export function enabledProviders(): OAuthProvider[] {
  const raw = (import.meta.env.VITE_AUTH_PROVIDERS as string | undefined) ?? "";
  const all: OAuthProvider[] = ["google", "facebook", "apple"];
  return raw.split(",").map((s) => s.trim().toLowerCase()).filter((s): s is OAuthProvider => all.includes(s as OAuthProvider));
}

export async function signInWithProvider(provider: OAuthProvider) {
  if (!supabase) throw new Error("No backend configured.");
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` },
  });
  if (error) throw error;
}

/**
 * The date of birth rides along in the signup metadata, where handle_new_user
 * reads it. If it is short of eighteen the trigger raises and the insert into
 * auth.users rolls back with it, so a refused signup leaves no account behind.
 * The form checks first only so the answer comes back in plain words.
 */
export async function signUpWithEmail(
  email: string, password: string, birthDate: string, captchaToken?: string,
) {
  if (!supabase) throw new Error("No backend configured.");
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
      data: { birth_date: birthDate },
      captchaToken,
    },
  });
  if (error) throw error;
}

export async function signInWithEmail(email: string, password: string, captchaToken?: string) {
  if (!supabase) throw new Error("No backend configured.");
  const { error } = await supabase.auth.signInWithPassword({
    email, password, options: { captchaToken },
  });
  if (error) throw error;
}

export async function sendPasswordReset(email: string, captchaToken?: string) {
  if (!supabase) throw new Error("No backend configured.");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
    captchaToken,
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase?.auth.signOut();
}

/**
 * Wrap an action that touches another person. Signed in, it just runs. Signed
 * out, it sends them to sign in rather than letting the database refuse the
 * write with nothing on screen to explain it.
 *
 * With no backend configured the app is still running on seed data, so nothing
 * is gated — that build is a demo and should stay clickable.
 */
export function useGate(): (fn: () => void) => void {
  const nav = useNavigate();
  const auth = useAuth();
  return (fn: () => void) => {
    if (!hasBackend || auth.status === "in") fn();
    else if (auth.status === "out") nav("/signin");
    // while loading, do nothing: a tap during the session check is a misfire
  };
}
