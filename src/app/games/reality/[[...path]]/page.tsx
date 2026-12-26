import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { RealityApp } from "@/components/reality/app";

export const metadata = { title: "Reality | Jedi Games" };

const fallback = <div className="min-h-96" aria-busy="true" />;

// One page for the shelf (/games/reality), each room's screen
// (/games/reality/CODE/screen) and its controller (/games/reality/CODE).
export default function RealityPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={fallback}>
          <Suspense fallback={fallback}>
            <RealityApp />
          </Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
