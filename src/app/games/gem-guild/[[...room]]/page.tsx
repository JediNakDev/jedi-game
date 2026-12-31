import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { GemGuildApp } from "@/components/gem-guild/app";

export const metadata = { title: "Gem Guild | Jedi Games" };
const fallback = <div className="min-h-96" aria-busy="true" />;

export default function GemGuildPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={fallback}>
          <Suspense fallback={fallback}><GemGuildApp /></Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
