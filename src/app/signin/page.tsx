"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useConvexAuth } from "convex/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { games } from "@/lib/games";
import { api } from "../../../convex/_generated/api";

const shelfPreview = games.slice(0, 5);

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
  const pending = signingIn || signingUp;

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

  const isSignIn = mode === "signIn";

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.1fr_1fr]">
      <div>
        <div className="flex items-center justify-between">
          <p className="text-lg font-extrabold tracking-tight">Jedi Games</p>
          <span className="md:hidden">
            <ThemeToggle />
          </span>
        </div>
        <h1 className="mt-6 max-w-[12ch] text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] sm:text-6xl">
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
              className="cart w-20 pt-6"
              style={{ "--cart": game.color, rotate: `${(i - 2) * 3}deg` } as CSSProperties}
            >
              <span className="grid h-12 place-items-center rounded-md bg-card">
                <game.icon className="size-5" style={{ color: game.color }} strokeWidth={2.5} />
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="fixed top-4 right-4 hidden md:block">
        <ThemeToggle />
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-2xl bg-card p-6 shadow-[inset_0_0_0_1px_var(--border)] sm:p-8">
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
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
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
      </form>
    </main>
  );
}
