import type { CSSProperties } from "react";
import { LENGTH, MAX_GUESSES, type Mark } from "../../../convex/lib/wordGuess";
import { cn } from "@/lib/utils";

export const markStyle: Record<Mark, string> = {
  g: "bg-(--eq-green) text-white",
  y: "bg-(--eq-yellow) text-[#1d1b3f]",
  r: "bg-(--word-miss) text-white",
};
const markName: Record<Mark, string> = { g: "right place", y: "in the word, wrong place", r: "not in the word" };

export type Row = { word: string; marks: string | null };

/** One row of five letter tiles. */
export function TileRow({
  word,
  marks,
  animate,
  typing,
  pending,
  bounce,
  size = "md",
  className,
}: {
  className?: string;
  word: string;
  marks: string | null;
  /** Flip the clues in, one tile after another. */
  animate?: boolean;
  /** The row being typed: letters pop in. */
  typing?: boolean;
  /** Sent, waiting for clues. */
  pending?: boolean;
  /** The winning row hops once the flips are done. */
  bounce?: boolean;
  size?: "md" | "sm";
}) {
  return (
    <li
      className={cn("grid grid-cols-5", size === "md" ? "gap-1.5" : "gap-0.5", pending && "anim-breathe", className)}
      aria-label={
        word
          ? [...word].map((c, i) => `${c.toUpperCase()}${marks ? ` ${markName[marks[i] as Mark]}` : ""}`).join(", ")
          : "empty row"
      }
    >
      {Array.from({ length: LENGTH }, (_, i) => {
        const char = word[i];
        const mark = (marks?.[i] as Mark | undefined) ?? null;
        return (
          <span
            key={`${i}${char ?? ""}${mark ?? ""}`}
            aria-hidden
            style={{ "--i": i, "--delay": `${LENGTH * 110 + 250 + i * 90}ms` } as CSSProperties}
            className={cn(
              "grid aspect-square place-items-center font-extrabold uppercase select-none",
              size === "md" ? "rounded-xl text-[clamp(1.25rem,6vw,1.875rem)]" : "size-3.5 rounded-[3px] text-[0px]",
              mark
                ? cn(markStyle[mark], "shadow-[inset_0_-4px_0_rgb(0_0_0/0.18)]")
                : char
                  ? "bg-card shadow-[inset_0_0_0_2px_var(--input)]"
                  : "shadow-[inset_0_0_0_2px_var(--border)]",
              mark && animate && "anim-flip",
              !mark && typing && char && "anim-pop",
            )}
          >
            <span className={cn(bounce && "anim-hop inline-block")}>{size === "md" ? char : null}</span>
          </span>
        );
      })}
    </li>
  );
}

/** The six-row board. Rows from `animateFrom` on flip in when their clues arrive. */
export function TileBoard({
  rows,
  typed,
  pending,
  shakes,
  animateFrom,
  won,
}: {
  rows: Row[];
  typed: string | null;
  pending: boolean;
  shakes: number;
  animateFrom: number;
  won: boolean;
}) {
  return (
    <ol className="grid w-full max-w-[min(22rem,calc((100dvh-27rem)*0.8))] min-w-[13rem] gap-1.5" aria-label="Guesses">
      {Array.from({ length: MAX_GUESSES }, (_, i) => {
        const row = rows[i];
        if (row) {
          return (
            <TileRow
              key={i}
              word={row.word}
              marks={row.marks}
              animate={i >= animateFrom}
              bounce={won && i === rows.length - 1 && i >= animateFrom}
            />
          );
        }
        if (i === rows.length && typed !== null) {
          return (
            <TileRow
              key={`typing-${shakes}`}
              className={shakes ? "anim-shake" : undefined}
              word={typed}
              marks={null}
              typing
              pending={pending}
            />
          );
        }
        return <TileRow key={i} word="" marks={null} />;
      })}
    </ol>
  );
}
