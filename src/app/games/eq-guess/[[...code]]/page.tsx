import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { EqGuessApp } from "@/components/eq-guess/app";

export const metadata = { title: "Equation Guess | Jedi Games" };

const fallback = <div className="min-h-96" aria-busy="true" />;

// One page for the lobby (/games/eq-guess) and every room (/games/eq-guess/CODE).
export default function EqGuessPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={fallback}>
          <Suspense fallback={fallback}>
            <EqGuessApp />
          </Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
