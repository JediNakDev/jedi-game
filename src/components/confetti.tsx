"use client";

import { useState, type CSSProperties } from "react";

const COLORS = ["var(--eq-green)", "var(--eq-yellow)", "var(--eq-red)", "#3e63dd", "#ededf8"];

/** A one-time burst of falling confetti. Hidden when reduced motion is on. */
export function Confetti({ pieces = 90 }: { pieces?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: pieces }, (_, i) => ({
      left: `${Math.random() * 100}%`,
      background: COLORS[i % COLORS.length],
      "--dx": `${(Math.random() - 0.5) * 260}px`,
      "--spin": `${(Math.random() - 0.5) * 1440}deg`,
      "--fall": `${2 + Math.random() * 1.8}s`,
      "--delay": `${Math.random() * 500}ms`,
      scale: `${0.6 + Math.random() * 0.8}`,
    })),
  );
  return (
    <div aria-hidden className="absolute">
      {bits.map((style, i) => (
        <span key={i} className="confetti-piece" style={style as CSSProperties} />
      ))}
    </div>
  );
}
