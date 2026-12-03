"use client";

import { useEffect, useEffectEvent, useState } from "react";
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

/**
 * Nine-cell input with an on-screen keypad and keyboard support.
 * `check` runs once all cells are full; its reason is shown and blocks submit.
 */
export function EquationEntry({
  submitLabel,
  onSubmit,
  check,
  keyMarks,
}: {
  submitLabel: string;
  /** Resolves to an error message, or null on success. */
  onSubmit: (value: string) => Promise<string | null>;
  check?: (value: string) => Check;
  /** Best clue seen so far for each character, to tint the keypad. */
  keyMarks?: Map<string, Mark>;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Bumped to replay the shake on the cells.
  const [shakes, setShakes] = useState(0);

  const full = value.length === CELLS;
  const verdict = full && check ? check(value) : null;
  const problem = error ?? (verdict && !verdict.ok ? verdict.reason : null);

  function reject() {
    setShakes((n) => n + 1);
    play("error");
  }
  function type(char: string) {
    if (value.length >= CELLS) return reject();
    setError(null);
    setValue(value + char);
    play("tap");
  }
  function erase() {
    if (value.length === 0) return;
    setError(null);
    setValue(value.slice(0, -1));
    play("erase");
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
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
    const char = KEY_ALIASES[e.key] ?? e.key;
    if (e.key === "Enter") void submit();
    else if (e.key === "Backspace") erase();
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
    <div className="flex max-w-[30rem] flex-col gap-4">
      <div key={shakes} className={shakes ? "anim-shake" : undefined}>
        <EquationCells value={value} cursor={full ? undefined : value.length} label="Your entry" editing />
      </div>
      <p role="status" className={cn("min-h-5 text-sm", problem ? "font-medium text-destructive" : "text-muted-foreground")}>
        {problem ?? (full ? "Ready. Press Enter or the button." : `${CELLS - value.length} cells left.`)}
      </p>
      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {DIGITS.slice(1).split("").map(key)}
          {key("0")}
        </div>
        <div className="flex gap-1.5">
          {SYMBOL_KEYS.map(key)}
          <Button
            type="button"
            variant="secondary"
            disabled={pending || value.length === 0}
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
