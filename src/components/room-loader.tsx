"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ALLOWED, displayChar } from "../../convex/lib/eqGuess";

const COLORS = ["var(--eq-green)", "var(--eq-yellow)", "var(--eq-red)", "#3e63dd", "#f76b15"];
const TILES = 5;

/**
 * Slot-machine tiles shown while a room is being made, joined or opened.
 * Each game passes its own symbols: digits for Equation Guess, pieces for chess.
 */
export function RoomLoader({
  label,
  symbols = [...ALLOWED],
  renderSymbol = displayChar,
}: {
  label: string;
  symbols?: string[];
  renderSymbol?: (symbol: string) => ReactNode;
}) {
  const [shown, setShown] = useState<string[]>(() => Array(TILES).fill(symbols[0]));
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pick = () => symbols[Math.floor(Math.random() * symbols.length)];
    const id = setInterval(() => setShown(Array.from({ length: TILES }, pick)), 110);
    return () => clearInterval(id);
  }, [symbols]);

  return (
    <div role="status" className="flex min-h-72 flex-col items-center justify-center gap-6 py-10">
      <div aria-hidden className="flex gap-2">
        {shown.map((s, i) => (
          <span
            key={i}
            className="anim-bob grid size-12 place-items-center rounded-xl text-2xl font-extrabold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] sm:size-14"
            style={{ background: COLORS[i % COLORS.length], "--delay": `${i * -260}ms` } as CSSProperties}
          >
            {renderSymbol(s)}
          </span>
        ))}
      </div>
      <p className="waiting-dots text-lg font-semibold">{label}</p>
    </div>
  );
}
