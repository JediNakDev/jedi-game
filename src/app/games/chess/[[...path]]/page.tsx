import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { ChessApp } from "@/components/chess/app";

export const metadata = { title: "Chess | Jedi Games" };

const fallback = <div className="min-h-96" aria-busy="true" />;

// One page for the variant picker (/games/chess), each variant's lobby
// (/games/chess/classic) and every room (/games/chess/CODE).
export default function ChessPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={fallback}>
          <Suspense fallback={fallback}>
            <ChessApp />
          </Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
