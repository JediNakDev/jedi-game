"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { useOauth, useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MusicToggle } from "@/components/music";
import { ThemeToggle } from "@/components/theme-toggle";
import { games } from "@/lib/games";
import { api } from "../../../convex/_generated/api";
import { cleanName, MAX_NAME_LENGTH } from "../../../convex/lib/names";

const shelfPreview = games.slice(0, 5);

const googleErrors: Record<string, string> = {
  ACCESS_DENIED: "Google sign-in was cancelled. Try again, or use another way in.",
  EXPIRED: "That Google sign-in took too long. Try again.",
  INVALID_FLOW: "That Google sign-in didn't go through. Try again.",
};

/** Random characters from an unambiguous alphabet. */
function randomText(length: number) {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}

const errorMessages: Record<string, string> = {
  INVALID_CREDENTIALS: "That username and password don't match. Check both and try again.",
  USER_NOT_FOUND: "That username and password don't match. Check both and try again.",
  RATE_LIMITED: "Too many attempts. Try again in a moment.",
  PASSWORD_TOO_SHORT: "Password is too short (at least 8 characters).",
  PASSWORD_TOO_LONG: "Password is too long.",
  PASSWORD_HAS_SURROUNDING_WHITESPACE: "Password can't start or end with a space.",
  PASSWORD_TOO_COMMON: "That password is too common. Pick another.",
  USERNAME_TOO_SHORT: "Username is too short.",
  USERNAME_TOO_LONG: "Username is too long.",
  USERNAME_HAS_SURROUNDING_WHITESPACE: "Username can't start or end with a space.",
  USERNAME_HAS_INVALID_CHARACTERS: "Username has characters that aren't allowed.",
  USERNAME_TAKEN: "That username is taken. Try another one.",
};

export default function SignInPage() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const { isAuthenticated } = useConvexAuth();
  const router = useRouter();
  const { signIn: signInWithGoogle } = useSignInWithGoogle(api.auth);
  const { flowError } = useOauth();
  const [redirecting, setRedirecting] = useState(false);
  const [guestName, setGuestName] = useState<string | null>(null);
  const setName = useMutation(api.users.setName);
  const pending = signingIn || signingUp || redirecting;
  const googleError = flowError ? (googleErrors[flowError.error] ?? "Google sign-in didn't work. Try again.") : null;

  useEffect(() => {
    if (!isAuthenticated) return;
    // Only follow same-site paths, never "//evil.example".
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/");
  }, [isAuthenticated, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const credentials = { username, password };
    const result = mode === "signIn" ? await signIn(credentials) : await signUp(credentials);
    if (result.status !== "complete") {
      setError(errorMessages[result.userError.error] ?? "Couldn't reach the server. Check your connection and try again.");
    }
  }

  async function continueWithGoogle() {
    setError(null);
    setRedirecting(true);
    // Come back to this page, which then forwards to ?next.
    const result = await signInWithGoogle({ redirectTo: window.location.href });
    if (result.status === "error") {
      setRedirecting(false);
      setError("Couldn't start Google sign-in. Check your connection and try again.");
    }
  }

  async function playAsGuest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const picked = cleanName(guestName ?? "");
    if ("error" in picked) return setError(picked.error);
    setRedirecting(true);
    let started = false;
    for (let attempt = 0; attempt < 3 && !started; attempt++) {
      const result = await signUp({ username: `guest-${randomText(5)}`, password: randomText(24) });
      if (result.status === "complete") started = true;
      else if (result.userError.error !== "USERNAME_TAKEN") break;
    }
    // The guest can still rename themselves from the header if this fails.
    if (started) await setName({ name: picked.name }).catch(() => {});
    // Next keeps this page's state for the next visit, so always clear the busy flag.
    setRedirecting(false);
    if (!started) setError("Couldn't start a guest session. Check your connection and try again.");
  }

  const isSignIn = mode === "signIn";

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.1fr_1fr]">
      <div className="anim-rise">
        <div className="flex items-center justify-between">
          <p className="text-lg font-extrabold tracking-tight">Jedi Games</p>
          <span className="flex md:hidden">
            <MusicToggle />
            <ThemeToggle />
          </span>
        </div>
        <h1 key={mode} className="anim-rise mt-6 max-w-[12ch] text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] sm:text-6xl">
          {isSignIn ? "Welcome back." : "Make an account."}
        </h1>
        <p className="mt-4 max-w-prose text-lg text-muted-foreground">
          {isSignIn
            ? "Sign in to get to your games."
            : "All you need is a username and a password."}
        </p>
        <div aria-hidden className="mt-10 hidden items-end gap-3 md:flex">
          {shelfPreview.map((game, i) => (
            <span
              key={game.slug}
              className="anim-drop cart w-20 pt-6"
              style={{ "--cart": game.color, rotate: `${(i - 2) * 3}deg`, "--delay": `${250 + i * 90}ms` } as CSSProperties}
            >
              <span className="grid h-12 place-items-center rounded-md bg-card">
                <game.icon className="size-5" style={{ color: game.color }} strokeWidth={2.5} />
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="fixed top-4 right-4 hidden gap-1 md:flex">
        <MusicToggle />
        <ThemeToggle />
      </div>

      {guestName !== null ? (
        <form
          onSubmit={playAsGuest}
          className="anim-rise flex flex-col gap-5 rounded-2xl bg-card p-6 shadow-[inset_0_0_0_1px_var(--border)] sm:p-8"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-extrabold tracking-tight">Play as a guest</h2>
            <p className="text-muted-foreground">You can change your name later from the top bar.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="guest-name">What should other players call you?</Label>
            <Input
              id="guest-name"
              name="nickname"
              autoComplete="nickname"
              autoFocus
              value={guestName}
              onChange={(e) => {
                setGuestName(e.target.value);
                setError(null);
              }}
              maxLength={MAX_NAME_LENGTH}
              required
              disabled={pending}
              className="h-11 text-base md:text-base"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={pending || !guestName.trim()} className="h-11 text-base">
            Start playing
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setGuestName(null);
              setError(null);
            }}
          >
            Back to sign in
          </Button>
        </form>
      ) : (
        <form
          onSubmit={onSubmit}
          style={{ "--delay": "120ms" } as CSSProperties}
          className="anim-rise flex flex-col gap-5 rounded-2xl bg-card p-6 shadow-[inset_0_0_0_1px_var(--border)] sm:p-8">
          <div className="flex flex-col">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              onClick={() => void continueWithGoogle()}
              className="h-11 text-base"
            >
              <GoogleMark />
              Continue with Google
            </Button>
          </div>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or use a username
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              disabled={pending}
              className="h-11 text-base md:text-base"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={isSignIn ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isSignIn ? undefined : 8}
              disabled={pending}
              className="h-11 text-base md:text-base"
            />
            {isSignIn ? null : (
              <p className="text-sm text-muted-foreground">At least 8 characters.</p>
            )}
          </div>
          {(error ?? googleError) ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error ?? googleError}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={pending} className="h-11 text-base">
            {isSignIn ? "Sign in" : "Create account"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {isSignIn ? "New here? " : "Already have an account? "}
            <button
              type="button"
              className="rounded font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
              onClick={() => {
                setMode(isSignIn ? "signUp" : "signIn");
                setError(null);
              }}
            >
              {isSignIn ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className="-mt-2 text-center text-sm text-muted-foreground">
            Just want to play?{" "}
            <button
              type="button"
              disabled={pending}
              className="rounded font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-50"
              onClick={() => {
                setError(null);
                setGuestName("");
              }}
            >
              Play as guest
            </button>
          </p>
        </form>
      )}
    </main>
  );
}
