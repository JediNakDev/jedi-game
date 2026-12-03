import { GameCatalog } from "@/components/game-catalog";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";

const catalogFallback = <div className="min-h-96" aria-busy="true" />;

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
        <h1 className="max-w-[14ch] text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] text-balance sm:text-7xl">
          What are we playing?
        </h1>
        <p className="mt-4 mb-10 max-w-prose text-lg text-muted-foreground">
          Small games that run in your browser. Pick one off the shelf.
        </p>
        <RequireAuth fallback={catalogFallback}>
          <GameCatalog />
        </RequireAuth>
      </main>
    </>
  );
}
