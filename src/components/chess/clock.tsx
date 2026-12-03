"use client";

import { useEffect, useRef, useState } from "react";
import type { Color } from "../../../convex/lib/chess";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";

/** "4:59", "1:02:03", and tenths under ten seconds: "8.4". */
export function formatClock(ms: number) {
  const t = Math.max(0, ms);
  if (t < 10_000) return (Math.floor(t / 100) / 10).toFixed(1);
  const s = Math.floor(t / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * Both players' time, ticking for the side to move. The server keeps the real
 * clock; the browser counts down from when it first saw each move, so a
 * browser whose clock is off by a few seconds still shows the right time.
 * Only the first position after loading uses the server's turn start.
 */
export function useClocks({
  running,
  ply,
  whiteMs,
  blackMs,
  turnStartedAt,
  you,
}: {
  running: Color | null;
  ply: number;
  whiteMs: number;
  blackMs: number;
  turnStartedAt: number | null;
  you: Color | null;
}) {
  const anchor = useRef<{ ply: number; at: number } | null>(null);
  const [live, setLive] = useState<{ ply: number; color: Color; ms: number } | null>(null);
  const base = running === "w" ? whiteMs : blackMs;

  useEffect(() => {
    if (!running) return;
    if (anchor.current?.ply !== ply) {
      const now = Date.now();
      anchor.current = { ply, at: anchor.current === null ? Math.min(now, turnStartedAt ?? now) : now };
    }
    const at = anchor.current.at;
    let lastSecond = Infinity;
    const tick = () => {
      const ms = base - (Date.now() - at);
      setLive({ ply, color: running, ms });
      const second = Math.ceil(ms / 1000);
      if (running === you && ms > 0 && ms <= 10_000 && second < lastSecond) play("tick");
      lastSecond = second;
    };
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [running, ply, base, turnStartedAt, you]);

  const current = live && live.ply === ply && live.color === running ? live.ms : base;
  return {
    w: running === "w" ? current : whiteMs,
    b: running === "b" ? current : blackMs,
  };
}

export function ClockFace({ ms, active, label }: { ms: number; active: boolean; label: string }) {
  const low = ms < 20_000;
  return (
    <span
      role="timer"
      aria-label={`${label}: ${formatClock(ms)}`}
      className={cn(
        "inline-flex min-w-[5.5ch] items-center justify-center rounded-xl px-3 py-1.5 text-2xl font-extrabold tabular-nums transition-colors sm:text-3xl",
        active
          ? low
            ? "anim-urgent bg-(--eq-red) text-white"
            : "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground",
      )}
    >
      {formatClock(ms)}
    </span>
  );
}
