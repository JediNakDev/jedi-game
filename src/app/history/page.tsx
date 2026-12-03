import { MatchHistory } from "@/components/match-history";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";

export const metadata = { title: "Your matches | Jedi Games" };

const historyFallback = <div className="min-h-96" aria-busy="true" />;

export default function HistoryPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
        <h1 className="anim-rise text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] sm:text-7xl">
          Your matches
        </h1>
        <p className="anim-rise mt-4 mb-10 max-w-prose text-lg text-muted-foreground">
          Every game you&apos;ve finished, newest first.
        </p>
        <RequireAuth fallback={historyFallback}>
          <MatchHistory />
        </RequireAuth>
      </main>
    </>
  );
}
