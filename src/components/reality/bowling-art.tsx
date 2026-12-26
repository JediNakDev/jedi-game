// Bowling's drawings. The lanes themselves are drawn on a canvas, in bowling-lane.tsx.

import { PINS, isStanding } from "../../../convex/lib/bowling";
import type { PlayerColor } from "../../../convex/lib/reality";
import { cn } from "@/lib/utils";

/** A pin 14 units tall, standing on 0,0. */
export const PIN_SHAPE =
  "M-1.5 0C-2.6 -2 -2.8 -4.6 -1.9 -6.8C-1.3 -8.3 -1 -9 -1.3 -10.6C-1.9 -12.6 -1 -14 0 -14C1 -14 1.9 -12.6 1.3 -10.6C1 -9 1.3 -8.3 1.9 -6.8C2.8 -4.6 2.6 -2 1.5 0Z";
export const PIN_BAND = "M-1.25 -9.6H1.25L1.2 -8.6H-1.2Z";

export function BowlingBall({ color, className }: { color: PlayerColor; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={className}>
      <circle cx="20" cy="20" r="19" fill={`var(--player-${color})`} />
      <path d="M20 39A19 19 0 0 0 39 20C39 16 37.5 12 35.5 9A19 19 0 0 1 9 35.5C12 37.5 16 39 20 39Z" fill="#000" opacity="0.16" />
      <ellipse cx="11.5" cy="11" rx="4.5" ry="3" transform="rotate(-45 11.5 11)" fill="#fff" opacity="0.45" />
      <g fill="#1d1b3f">
        <circle cx="21" cy="11" r="2.3" />
        <circle cx="28" cy="13.5" r="2.3" />
        <circle cx="23" cy="19" r="2.7" />
      </g>
    </svg>
  );
}

export function BowlingPin({ className }: { className?: string }) {
  return (
    <svg viewBox="-3.5 -14.5 7 15" aria-hidden className={className}>
      <path d={PIN_SHAPE} fill="var(--pin)" stroke="var(--pin-edge)" strokeWidth="0.5" />
      <path d={PIN_BAND} fill="var(--player-red)" />
    </svg>
  );
}

/** The ten spots from above, with the pins still standing filled in. */
export function PinSpots({ rack, className }: { rack: number; className?: string }) {
  const up = PINS.filter((_, i) => isStanding(rack, i)).length;
  return (
    <svg viewBox="-22 -1.5 44 40.5" role="img" aria-label={`${up} pins standing`} className={className}>
      {PINS.map(({ x, y }, i) => (
        <circle
          key={i}
          cx={x}
          cy={174 - y}
          r="3.6"
          className={cn(isStanding(rack, i) ? "fill-foreground" : "fill-muted")}
        />
      ))}
    </svg>
  );
}
