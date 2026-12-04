import type { CSSProperties } from "react";
import { CELLS, displayChar, type Mark } from "../../../convex/lib/eqGuess";
import { cn } from "@/lib/utils";

const markStyle: Record<Mark, string> = {
  g: "bg-(--eq-green) text-white",
  y: "bg-(--eq-yellow) text-[#1d1b3f]",
  r: "bg-(--eq-red) text-white",
};
const markName: Record<Mark, string> = {
  g: "right place",
  y: "in the equation, wrong place",
  r: "not in the equation",
};

/**
 * A row of nine cells. Cells with marks show their traffic-light color and
 * flip in one after another; typed cells pop in while `editing`.
 */
export function EquationCells({
  value,
  marks,
  cursor,
  size = "md",
  label,
  editing = false,
  onSelect,
}: {
  value: string;
  marks?: string | null;
  /** Index of the cell being typed into, if this row is being edited. */
  cursor?: number;
  size?: "sm" | "md";
  label?: string;
  editing?: boolean;
  /** Makes each cell a button that picks it, for editing. */
  onSelect?: (index: number) => void;
}) {
  return (
    <ol
      aria-label={label ?? value.split("").map(displayChar).join(" ")}
      className={cn("grid grid-cols-9", size === "md" ? "max-w-[30rem] gap-1.5" : "max-w-[19rem] gap-1")}
    >
      {Array.from({ length: CELLS }, (_, i) => {
        const char = value[i]?.trim();
        const mark = marks?.[i] as Mark | undefined;
        return (
          <li
            // A new key remounts the cell, which replays its animation.
            key={`${i}${char ?? ""}${mark ?? ""}`}
            style={{ "--i": i } as CSSProperties}
            aria-label={char ? `${displayChar(char)}${mark ? `, ${markName[mark]}` : ""}` : "empty"}
            className={cn(
              "relative grid aspect-square place-items-center font-bold tabular-nums select-none",
              size === "md" ? "rounded-lg text-xl sm:text-2xl" : "rounded-md text-sm sm:text-base",
              mark
                ? markStyle[mark]
                : char
                  ? "bg-card shadow-[inset_0_0_0_2px_var(--input)]"
                  : "shadow-[inset_0_0_0_2px_var(--border)]",
              cursor === i && "shadow-[inset_0_0_0_3px_var(--ring)]",
              mark ? "anim-flip" : editing && char && "anim-pop",
            )}
          >
            {char ? displayChar(char) : null}
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-label={`Cell ${i + 1}${char ? `, ${displayChar(char)}` : ", empty"}`}
                aria-current={cursor === i || undefined}
                className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-ring"
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
