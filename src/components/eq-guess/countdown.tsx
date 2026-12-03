"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";

/** Time left until `endsAt`, ticking once a second. */
export function Countdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  useEffect(() => {
    if (left > 0 && left <= 10) play("tick");
  }, [left]);
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
        left <= 30 ? "anim-urgent bg-(--eq-red) text-white" : "bg-muted",
      )}
    >
      <Timer className="size-4" aria-hidden />
      <span className="sr-only">Time left: </span>
      {text}
    </span>
  );
}
