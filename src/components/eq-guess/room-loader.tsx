"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ALLOWED } from "../../../convex/lib/eqGuess";
import { displayChar } from "../../../convex/lib/eqGuess";

const COLORS = ["var(--eq-green)", "var(--eq-yellow)", "var(--eq-red)", "#3e63dd"];
const random = () => ALLOWED[Math.floor(Math.random() * ALLOWED.length)];

/** Slot-machine tiles shown while a room is being made, joined or opened. */
export function RoomLoader({ label }: { label: string }) {
  const [chars, setChars] = useState("?????");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setChars(Array.from({ length: 5 }, random).join("")), 110);
    return () => clearInterval(id);
  }, []);

  return (
    <div role="status" className="flex min-h-72 flex-col items-center justify-center gap-6 py-10">
      <div aria-hidden className="flex gap-2">
        {[...chars].map((c, i) => (
          <span
            key={i}
            className="anim-bob grid size-12 place-items-center rounded-xl text-2xl font-extrabold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] sm:size-14"
            style={{ background: COLORS[i % COLORS.length], "--delay": `${i * -260}ms` } as CSSProperties}
          >
            {displayChar(c)}
          </span>
        ))}
      </div>
      <p className="waiting-dots text-lg font-semibold">{label}</p>
    </div>
  );
}
