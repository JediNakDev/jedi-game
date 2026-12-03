import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { WordGuessApp } from "@/components/word-guess/app";

export const metadata = { title: "Word Guess | Jedi Games" };

const fallback = <div className="min-h-96" aria-busy="true" />;

// One page for the daily word (/games/word-guess) and practice (/games/word-guess/practice).
export default function WordGuessPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={fallback}>
          <Suspense fallback={fallback}>
            <WordGuessApp />
          </Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
