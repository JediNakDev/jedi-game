"use client";

import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { CornerDownLeft, Delete } from "lucide-react";
import { ALLOWED, CELLS, DIGITS, displayChar, type Check, type Mark } from "../../../convex/lib/eqGuess";
import { Button } from "@/components/ui/button";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { EquationCells } from "./equation-cells";

const SYMBOL_KEYS = ["+", "-", "*", "/", "^", "="];
const KEY_ALIASES: Record<string, string> = { x: "*", X: "*", "×": "*", "÷": "/", "−": "-" };
const keyTone: Record<Mark, string> = {
  g: "bg-(--eq-green) text-white hover:bg-(--eq-green)/90",
  y: "bg-(--eq-yellow) text-[#1d1b3f] hover:bg-(--eq-yellow)/90",
  r: "bg-(--eq-red)/80 text-white hover:bg-(--eq-red)/70",
};

const EMPTY = Array<string>(CELLS).fill("");

/**
 * Nine-cell input with an on-screen keypad and keyboard support. Tap a cell
 * or use the arrow keys to edit anywhere in the equation.
 * `check` runs once all cells are full; its reason is shown and blocks submit.
 */
export function EquationEntry({
  submitLabel,
  onSubmit,
  check,
  keyMarks,
  gutter,
}: {
  submitLabel: string;
  /** Resolves to an error message, or null on success. */
  onSubmit: (value: string) => Promise<string | null>;
  check?: (value: string) => Check;
  /** Best clue seen so far for each character, to tint the keypad. */
  keyMarks?: Map<string, Mark>;
  /** Shown left of the cells, like the round number on guess rows, so the entry lines up with them. */
  gutter?: ReactNode;
}) {
  const [cells, setCells] = useState(EMPTY);
  // The cell the next character goes into; CELLS means past the end.
  const [cursor, setCursor] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Bumped to replay the shake on the cells.
  const [shakes, setShakes] = useState(0);

  const value = cells.join("");
  const left = cells.filter((c) => !c).length;
  const full = left === 0;
  const verdict = full && check ? check(value) : null;
  const problem = error ?? (verdict && !verdict.ok ? verdict.reason : null);

  function reject() {
    setShakes((n) => n + 1);
    play("error");
  }
  function edit(next: string[], nextCursor: number) {
    setError(null);
    setCells(next);
    setCursor(nextCursor);
  }
  function type(char: string) {
    // Past the end, fill the first gap if there is one.
    const at = cursor < CELLS ? cursor : cells.indexOf("");
    if (at === -1) return reject();
    edit(cells.with(at, char), at + 1);
    play("tap");
  }
  function erase() {
    // Clear the selected cell, or else the one before it.
    const at = cursor < CELLS && cells[cursor] ? cursor : cursor - 1;
    if (at < 0 || !cells[at]) {
      if (at >= 0) setCursor(at);
      return;
    }
    edit(cells.with(at, ""), at);
    play("erase");
  }
  function moveTo(i: number) {
    setCursor(Math.max(0, Math.min(CELLS, i)));
  }
  async function submit() {
    if (pending) return;
    if (!full || (verdict && !verdict.ok)) return reject();
    setPending(true);
    play("submit");
    const message = await onSubmit(value);
    setPending(false);
    if (message) {
      setError(message);
      reject();
    }
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [role=dialog]")) return;
    const char = KEY_ALIASES[e.key] ?? e.key;
    if (e.key === "Enter") void submit();
    else if (e.key === "Backspace") erase();
    else if (e.key === "Delete") {
      if (cursor < CELLS && cells[cursor]) edit(cells.with(cursor, ""), cursor);
    } else if (e.key === "ArrowLeft") moveTo(cursor - 1);
    else if (e.key === "ArrowRight") moveTo(cursor + 1);
    else if (e.key === "Home") moveTo(0);
    else if (e.key === "End") moveTo(CELLS);
    else if (char.length === 1 && ALLOWED.includes(char)) type(char);
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const key = (char: string) => (
    <Button
      key={char}
      type="button"
      variant="secondary"
      disabled={pending}
      onClick={() => type(char)}
      aria-label={char === "^" ? "Exponent" : displayChar(char)}
      className={cn(
        "h-12 min-w-0 flex-1 px-0 text-lg font-bold tabular-nums transition-[scale,background-color] active:scale-90",
        keyMarks?.get(char) && keyTone[keyMarks.get(char)!],
      )}
    >
      {displayChar(char)}
    </Button>
  );

  return (
    <div className={cn("flex flex-col gap-4", gutter === undefined ? "max-w-[30rem]" : "max-w-[32rem]")}>
      <div className={cn(gutter !== undefined && "flex items-center gap-2 sm:gap-3")}>
        {gutter !== undefined ? (
          <span className="w-5 shrink-0 text-right text-sm font-bold tabular-nums">{gutter}</span>
        ) : null}
        <div key={shakes} className={cn("flex-1", shakes ? "anim-shake" : undefined)}>
          <EquationCells
            value={cells.map((c) => c || " ").join("")}
            cursor={cursor < CELLS ? cursor : undefined}
            onSelect={(i) => {
              setCursor(i);
              play("tap");
            }}
            label="Your entry"
            editing
          />
        </div>
      </div>
      <p
        role="status"
        className={cn(
          "min-h-5 text-sm",
          gutter !== undefined && "pl-7 sm:pl-8",
          problem ? "font-medium text-destructive" : "text-muted-foreground",
        )}
      >
        {problem ??
          (full
            ? "Ready. Press Enter or the button."
            : `${left} ${left === 1 ? "cell" : "cells"} left. Tap a cell to change it.`)}
      </p>
      <div className={cn("flex flex-col gap-1.5", gutter !== undefined && "pl-7 sm:pl-8")}>
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {DIGITS.slice(1).split("").map(key)}
          {key("0")}
        </div>
        <div className="flex gap-1.5">
          {SYMBOL_KEYS.map(key)}
          <Button
            type="button"
            variant="secondary"
            disabled={pending || left === CELLS}
            onClick={erase}
            aria-label="Delete"
            className="h-12 min-w-0 flex-[1.6] px-0 transition-[scale] active:scale-90"
          >
            <Delete />
          </Button>
        </div>
        <Button
          type="button"
          size="lg"
          disabled={!full || pending || (verdict !== null && !verdict.ok)}
          onClick={() => void submit()}
          className="mt-1 h-12 text-base"
        >
          {submitLabel}
          <CornerDownLeft />
        </Button>
      </div>
    </div>
  );
}
