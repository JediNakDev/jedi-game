"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { History } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { MusicToggle } from "@/components/music";
import { SoundToggle } from "@/components/sound-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { api } from "../../convex/_generated/api";

export function SiteHeader() {
  const viewer = useQuery(api.users.viewer);
  const { signOut } = useAuthActions();

  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
      <Link
        href="/"
        className="rounded-md text-lg font-extrabold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        Jedi Games
      </Link>
      <div className="flex items-center gap-1 text-sm sm:gap-2">
        <MusicToggle />
        <SoundToggle />
        <ThemeToggle />
        {viewer ? (
          <>
            <Link href="/history" aria-label="Your matches" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <History />
              <span className="hidden sm:inline">Matches</span>
            </Link>
            <span className="hidden text-muted-foreground sm:inline">
              {viewer.isGuest ? "Playing as " : "Signed in as "}
              <span className="font-medium text-foreground">{viewer.name}</span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              Sign out
            </Button>
          </>
        ) : null}
      </div>
    </header>
  );
}
