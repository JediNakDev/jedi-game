import type { CSSProperties } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { EqGuessLobby } from "@/components/eq-guess/lobby";
import { EquationCells } from "@/components/eq-guess/equation-cells";

export const metadata = { title: "Equation Guess | Jedi Games" };

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

const lobbyFallback = <div className="min-h-48" aria-busy="true" />;

export default function EqGuessPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
        <h1 className="anim-rise text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] text-balance sm:text-7xl">
          Equation Guess
        </h1>
        <p className="anim-rise mt-4 max-w-prose text-lg text-muted-foreground" style={delay(80)}>
          You and your opponent each hide a nine-cell equation. Take turns guessing each other&apos;s. Every guess
          comes back lit up, and the first to crack the other&apos;s equation wins.
        </p>

        <p className="anim-rise mt-3 max-w-prose text-sm text-muted-foreground" style={delay(140)}>
          Heavily inspired by the final game of <cite className="not-italic font-medium text-foreground">The Devil&apos;s Plan</cite>{" "}
          season 3.
        </p>

        <div className="anim-rise mt-8 mb-12 flex flex-col gap-2" style={delay(200)} aria-label="Example guess and clues">
          <EquationCells value="12*3+4=40" marks="gygyrygry" label="Example guess with clues" />
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span><span className="mr-1.5 inline-block size-3 rounded-sm bg-(--eq-green) align-middle" />Right place</span>
            <span><span className="mr-1.5 inline-block size-3 rounded-sm bg-(--eq-yellow) align-middle" />In the equation, wrong place</span>
            <span><span className="mr-1.5 inline-block size-3 rounded-sm bg-(--eq-red) align-middle" />Not in the equation</span>
          </p>
        </div>

        <div className="anim-rise" style={delay(280)}>
          <RequireAuth fallback={lobbyFallback}>
            <EqGuessLobby />
          </RequireAuth>
        </div>

        <section className="mt-14 max-w-prose">
          <h2 className="text-2xl font-bold tracking-tight">Rules</h2>
          <ol className="mt-4 flex list-decimal flex-col gap-3 pl-5 marker:font-bold">
            <li>
              Both players get 5 minutes to write a secret equation. Use exactly 9 cells: one digit or symbol per
              cell, from 0–9 and + − × ÷ ^ =. Miss the time and you lose.
            </li>
            <li>
              The equation must be true and use exactly one =. It has to start and end with a number, never put two
              symbols side by side, and never start a number with 0, like 07. ^ means &ldquo;to the power of&rdquo;
              and is worked out first, then × and ÷, then + and −.
            </li>
            <li>
              Each round, both players have 5 minutes to guess the other&apos;s equation. A guess only needs 9
              cells, it doesn&apos;t have to be true. Skip a round and you get no clues for it.
            </li>
            <li>
              When both guesses are in, or the time runs out, the clues appear. If a guess repeats a character the
              equation has only once, the extras turn red.
            </li>
            <li>
              The first to guess the whole equation wins. If you both get it in the same round, you write new
              equations and play again.
            </li>
          </ol>
        </section>
      </main>
    </>
  );
}
