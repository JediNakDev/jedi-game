"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useConvexAuth } from "convex/react";
import { GameCatalog } from "@/components/game-catalog";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/signin");
  }, [isLoading, isAuthenticated, router]);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Games</h1>
        {isAuthenticated ? (
          <GameCatalog />
        ) : (
          <p className="text-sm text-muted-foreground">Loading…</p>
        )}
      </main>
    </>
  );
}
