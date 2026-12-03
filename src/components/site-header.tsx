"use client";

import Link from "next/link";
import { Gamepad2, LogOut } from "lucide-react";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Button } from "@/components/ui/button";
import { api } from "../../convex/_generated/api";

export function SiteHeader() {
  const viewer = useQuery(api.users.viewer);
  const { signOut } = useAuthActions();

  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Gamepad2 className="size-5" />
          Jedi Games
        </Link>
        {viewer && (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">{viewer.username}</span>
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              <LogOut />
              Sign out
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
