"use client";

import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EquationCells } from "./equation-cells";

export function ClueLegend() {
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
      <span><span className="mr-1.5 inline-block size-3 rounded-sm bg-(--eq-green) align-middle" />Right place</span>
      <span><span className="mr-1.5 inline-block size-3 rounded-sm bg-(--eq-yellow) align-middle" />In the equation, wrong place</span>
      <span><span className="mr-1.5 inline-block size-3 rounded-sm bg-(--eq-red) align-middle" />Not in the equation</span>
    </p>
  );
}

/** The "?" button: how to play, in a dialog. */
export function RulesButton() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="How to play" title="How to play" />}>
        <CircleHelp />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] gap-5 overflow-y-auto p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">How to play</DialogTitle>
          <DialogDescription className="text-base">
            Hide a nine-cell equation, then race your opponent to crack theirs.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <EquationCells value="12*3+4=40" marks="gygyrygry" size="sm" label="Example guess with clues" />
          <ClueLegend />
        </div>
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-[0.9375rem] leading-relaxed marker:font-bold">
          <li>
            Both players get 5 minutes to write a secret equation. Use exactly 9 cells: one digit or symbol per cell,
            from 0–9 and + − × ÷ ^ =. Miss the time and you lose.
          </li>
          <li>
            The equation must be true and use exactly one =. Each of + − × ÷ ^ can appear at most once. It has to start and end with a number, never put two
            symbols side by side, and never start a number with 0, like 07. ^ means &ldquo;to the power of&rdquo; and
            is worked out first, then × and ÷, then + and −.
          </li>
          <li>
            Each round, both players have 5 minutes to guess the other&apos;s equation. A guess only needs 9 cells,
            unless the room creator turned on <strong>Guesses must be true equations</strong> in settings. Skip a round
            and you get no clues for it. Tap a cell to change it.
          </li>
          <li>
            When both guesses are in, or the time runs out, the clues appear. If a guess repeats a character the
            equation has only once, the extras turn red.
          </li>
          <li>
            The first to guess the whole equation wins. If you both get it in the same round, both equations are
            shown, and once you&apos;re both ready you write new ones and play again. After a match, you can both press
            <strong> Play again in this room</strong> for another, and the room keeps score.
          </li>
        </ol>
      </DialogContent>
    </Dialog>
  );
}
