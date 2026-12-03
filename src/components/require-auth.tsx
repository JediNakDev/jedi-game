"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useConvexAuth } from "convex/react";

/** Renders children for signed-in users and sends everyone else to /signin, then back. */
export function RequireAuth({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const router = useRouter();
  const signedOut = !isLoading && !isAuthenticated;

  useEffect(() => {
    if (!signedOut) return;
    const here = window.location.pathname + window.location.search;
    router.replace(here === "/" ? "/signin" : `/signin?next=${encodeURIComponent(here)}`);
  }, [signedOut, router]);

  return isAuthenticated ? children : fallback;
}
