import type { CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { GameCatalog } from "@/components/game-catalog";
import { GitHubMark, REPO_URL } from "@/components/github-mark";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";

const catalogFallback = <div className="min-h-96" aria-busy="true" />;

// Loose clue tiles that bob beside the headline on wide screens.
const tiles = [
  { char: "7", color: "var(--eq-green)", top: "8%", left: "12%", rotate: -8 },
  { char: "×", color: "var(--eq-yellow)", top: "46%", left: "0%", rotate: 6 },
  { char: "=", color: "#3e63dd", top: "0%", left: "58%", rotate: 10 },
  { char: "4", color: "var(--eq-red)", top: "52%", left: "50%", rotate: -5 },
  { char: "^", color: "var(--eq-green)", top: "26%", left: "78%", rotate: 4 },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
        <div className="flex items-start justify-between gap-8">
          <div>
            <h1 className="anim-rise max-w-[14ch] text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] text-balance sm:text-7xl">
              What are we playing?
            </h1>
            <p
              className="anim-rise mt-4 mb-10 max-w-prose text-lg text-muted-foreground"
              style={{ "--delay": "100ms" } as CSSProperties}
            >
              Small games that run in your browser. Pick one off the shelf.
            </p>
          </div>
          <div aria-hidden className="relative hidden h-40 w-72 shrink-0 lg:block">
            {tiles.map((t, i) => (
              <span
                key={i}
                className="anim-drop absolute"
                style={{ top: t.top, left: t.left, "--delay": `${300 + i * 90}ms` } as CSSProperties}
              >
                <span
                  className="anim-bob grid size-14 place-items-center rounded-xl text-2xl font-extrabold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)]"
                  style={{ background: t.color, rotate: `${t.rotate}deg`, "--delay": `${i * 400}ms` } as CSSProperties}
                >
                  {t.char}
                </span>
              </span>
            ))}
          </div>
        </div>
        <RequireAuth fallback={catalogFallback}>
          <GameCatalog />
        </RequireAuth>

        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="anim-rise group mt-12 flex flex-col gap-4 rounded-2xl border-2 border-dashed border-border px-6 py-6 outline-none transition-colors hover:border-(--ring) focus-visible:ring-3 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
          style={{ "--delay": "400ms" } as CSSProperties}
        >
          <span className="flex flex-col gap-1">
            <span className="text-xl font-bold tracking-tight">There&apos;s room on this shelf.</span>
            <span className="text-muted-foreground">
              Jedi Games is open source. Build a game, fix a bug, or suggest an idea on GitHub.
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground sm:self-auto">
            <GitHubMark />
            Add a game
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </a>
      </main>
    </>
  );
}
