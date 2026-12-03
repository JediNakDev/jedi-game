"use client";

import { Delete } from "lucide-react";
import type { Mark } from "../../../convex/lib/wordGuess";
import { cn } from "@/lib/utils";
import { markStyle } from "./tiles";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const rank: Record<Mark, number> = { r: 0, y: 1, g: 2 };

/** The best clue each letter has earned so far. */
export function letterMarks(rows: { word: string; marks: string | null }[]) {
  const best = new Map<string, Mark>();
  for (const { word, marks } of rows) {
    if (!marks) continue;
    [...word].forEach((c, i) => {
      const m = marks[i] as Mark;
      const seen = best.get(c);
      if (!seen || rank[m] > rank[seen]) best.set(c, m);
    });
  }
  return best;
}

export function Keyboard({
  marks,
  disabled,
  onLetter,
  onErase,
  onEnter,
}: {
  marks: Map<string, Mark>;
  disabled: boolean;
  onLetter: (c: string) => void;
  onErase: () => void;
  onEnter: () => void;
}) {
  const base =
    "grid h-12 min-w-0 flex-1 place-items-center rounded-lg text-base font-bold uppercase transition-[scale,background-color] select-none active:scale-90 disabled:opacity-60 sm:h-14 sm:text-lg";
  return (
    <div className="flex w-full max-w-lg flex-col gap-1.5" aria-label="Keyboard">
      {ROWS.map((row, r) => (
        <div key={row} className={cn("flex gap-1.5", r === 1 && "px-[5%]")}>
          {r === 2 ? (
            <button type="button" disabled={disabled} onClick={onEnter} className={cn(base, "flex-[1.6] bg-primary text-xs text-primary-foreground sm:text-sm")}>
              Enter
            </button>
          ) : null}
          {[...row].map((c) => {
            const m = marks.get(c);
            return (
              <button
                key={c}
                type="button"
                disabled={disabled}
                onClick={() => onLetter(c)}
                aria-label={c.toUpperCase()}
                className={cn(base, m ? markStyle[m] : "bg-secondary text-secondary-foreground hover:bg-accent")}
              >
                {c}
              </button>
            );
          })}
          {r === 2 ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onErase}
              aria-label="Delete"
              className={cn(base, "flex-[1.6] bg-secondary text-secondary-foreground hover:bg-accent")}
            >
              <Delete className="size-5" />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
