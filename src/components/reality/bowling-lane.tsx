"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import {
  BALL_RADIUS,
  LANE,
  PINS,
  SHOW_MS,
  STEP_MS,
  isStanding,
  newRoll,
  rackBefore,
  scoreSheet,
  stepRoll,
  throwMs,
  type PinBody,
  type Roll,
} from "../../../convex/lib/bowling";
import type { PlayerColor } from "../../../convex/lib/reality";
import { play } from "@/lib/sound";
import { PIN_BAND, PIN_SHAPE } from "./bowling-art";

export type Lane = FunctionReturnType<typeof api.bowling.lanes>[number];

/**
 * Plays throws one at a time as they arrive. `cleared` throws are over and done
 * with, and `landed` have hit the pins, so their score can show. Throws from
 * before this device started watching count as both.
 */
export function useThrowPlayback(throws: Lane["throws"]) {
  const [landed, setLanded] = useState(throws.length);
  const [cleared, setCleared] = useState(throws.length);
  const rolling = throws.length > cleared;
  const ms = rolling ? throwMs(throws, cleared) : 0;
  useEffect(() => {
    if (!rolling) return;
    const land = setTimeout(() => setLanded(cleared + 1), ms);
    const clear = setTimeout(() => setCleared(cleared + 1), ms + SHOW_MS);
    return () => {
      clearTimeout(land);
      clearTimeout(clear);
    };
  }, [rolling, cleared, ms]);
  return { landed, cleared, rolling, sheet: scoreSheet(throws.slice(0, landed).map((t) => t.down)) };
}

/** What a throw is called once it lands. */
export function throwName(throws: Lane["throws"], index: number) {
  const { frames } = scoreSheet(throws.slice(0, index + 1).map((t) => t.down));
  const mark = frames.flatMap((f) => f.marks).at(-1);
  if (mark === "X") return "Strike!";
  if (mark === "/") return "Spare!";
  return mark === "-" ? "Miss" : (mark ?? "");
}

// A low camera behind the foul line. Keep the rack in sight as we track
// partway down the lane. All distances used by the simulation stay in inches.
export const LANE_ASPECT = 100 / 90;
const HIT_GAP_MS = 45;
let shapes: { pin: Path2D; band: Path2D } | null = null;

function camera(travel: number) {
  return (x: number, y: number) => {
    const scale = 210 / Math.max(25, 82 + y - travel);
    return { x: 50 + x * scale, y: 1 + 32 * scale, scale };
  };
}

type Paint = {
  g: CanvasRenderingContext2D;
  css: (variable: string) => string;
  project: ReturnType<typeof camera>;
};

function drawBoards({ g, css, project }: Paint) {
  const { halfWidth, gutter, end } = LANE;
  function strip(left: number, right: number, near: number, far: number, color: string) {
    g.fillStyle = css(color);
    g.beginPath();
    for (const p of [project(left, near), project(right, near), project(right, far), project(left, far)]) {
      g.lineTo(p.x, p.y);
    }
    g.closePath();
    g.fill();
  }

  g.fillStyle = css("--lane-pit");
  g.fillRect(0, 0, 100, 90);
  const deck = project(0, end).y;
  g.fillStyle = css("--lane-rail");
  g.fillRect(0, deck - 19, 100, 1);
  g.fillStyle = css("--pin");
  for (const x of [7, 31, 55, 79]) g.fillRect(x, deck - 17, 14, 0.5);

  const edge = halfWidth + gutter;
  strip(-edge - 2, edge + 2, -12, end, "--lane-rail");
  strip(-edge, edge, -12, end, "--lane-gutter");
  strip(-halfWidth, halfWidth, -12, end, "--lane-wood");
  for (let x = -halfWidth; x < halfWidth; x += 3) {
    strip(x, x + 0.13, -12, end, "--lane-seam");
    for (let y = (x * 13) % 45; y < end; y += 45) {
      strip(x, x + 3, y, y + 0.22, "--lane-seam");
    }
  }
  g.globalAlpha = 0.16;
  for (const x of [-17, -15, 12, 14]) strip(x, x + 1.2, -12, end, "--pin");
  g.globalAlpha = 1;
  strip(-halfWidth, halfWidth, -0.5, 0, "--lane-pit");
  g.fillStyle = css("--lane-pit");
  for (let i = -3; i <= 3; i++) {
    const p = project(i * 5, 53 - Math.abs(i) * 4);
    g.beginPath();
    g.moveTo(p.x, p.y - p.scale * 1.6);
    g.lineTo(p.x + p.scale, p.y);
    g.lineTo(p.x - p.scale, p.y);
    g.fill();
  }
}

function shadow({ g, css }: Paint, radius: number) {
  g.fillStyle = css("--lane-pit");
  g.save();
  g.globalAlpha *= 0.32;
  g.beginPath();
  g.ellipse(0, 0, radius, radius * 0.28, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Draws a pin where it is, toppling the way it was hit. */
function drawPin(paint: Paint, pin: { x: number; y: number }, home: { x: number; y: number }, fade: number) {
  const { g, css, project } = paint;
  shapes ??= { pin: new Path2D(PIN_SHAPE), band: new Path2D(PIN_BAND) };
  const dx = pin.x - home.x;
  const dy = pin.y - home.y;
  const tilt = Math.min(1, Math.hypot(dx, dy) / 6);
  // Falling pins drop into the pit behind the lane.
  const alpha = fade * Math.min(1, Math.max(0, (LANE.end + 6 - pin.y) / 8));
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  const point = project(pin.x, pin.y);
  g.translate(point.x, point.y);
  g.scale(point.scale, point.scale);
  shadow(paint, 2.8);
  g.rotate(Math.atan2(dx, Math.abs(dy)) * tilt);
  g.scale(1, 1 - tilt * 0.7 * Math.abs(dy) / Math.max(1, Math.hypot(dx, dy)));
  g.fillStyle = css("--pin");
  g.fill(shapes.pin);
  g.strokeStyle = css("--pin-edge");
  g.lineWidth = 0.5;
  g.stroke(shapes.pin);
  g.fillStyle = css("--player-red");
  g.fill(shapes.band);
  g.restore();
}

function drawBall(paint: Paint, color: PlayerColor, x: number, y: number, gutter: boolean) {
  const { g, css, project } = paint;
  const point = project(x, y);
  const r = BALL_RADIUS;
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, (LANE.end + 4 - y) / 8));
  g.translate(point.x, point.y);
  g.scale(point.scale, point.scale);
  shadow(paint, r);
  g.translate(0, gutter ? -r * 0.6 : -r);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = css(`--player-${color}`);
  g.fill();
  g.clip();

  // Rotate the holes around the horizontal axle. Their projected height
  // approaches zero at the silhouette before they pass behind the ball.
  const turn = y / r + 0.35;
  // A tilted stripe on the sphere stays visible between passes of the holes.
  g.save();
  g.globalAlpha *= 0.38;
  g.strokeStyle = css("--pin");
  g.lineWidth = 0.45;
  g.beginPath();
  let visible = false;
  for (let i = 0; i <= 64; i++) {
    const angle = i * Math.PI / 32;
    const x = 0.6 * Math.cos(angle);
    const y = 0.8 * Math.cos(angle);
    const z = Math.sin(angle);
    const front = y * Math.sin(turn) + z * Math.cos(turn) > 0;
    const up = y * Math.cos(turn) - z * Math.sin(turn);
    if (front && visible) g.lineTo(x * r, up * r);
    else g.moveTo(x * r, up * r);
    visible = front;
  }
  g.stroke();
  g.restore();
  g.fillStyle = css("--lane-pit");
  for (const [hx, offset] of [[-1, 0.25], [1, 0.25], [0, -0.27]]) {
    const face = Math.cos(turn + offset);
    if (face <= 0) continue;
    g.beginPath();
    g.ellipse(hx, -Math.sin(turn + offset) * Math.sqrt(r * r - hx * hx), 0.55, 0.55 * face, 0, 0, 2 * Math.PI);
    g.fill();
  }
  const shade = g.createRadialGradient(-1.3, -1.8, 0, 0, 0, r);
  shade.addColorStop(0, css("--pin"));
  shade.addColorStop(0.45, "transparent");
  shade.addColorStop(1, css("--lane-pit"));
  g.globalAlpha *= 0.56;
  g.fillStyle = shade;
  g.fillRect(-r, -r, 2 * r, 2 * r);
  g.fillStyle = css("--pin");
  g.beginPath();
  g.ellipse(-1.7, -2.3, 1, 0.36, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** One player's lane, pins at the top. Replays each throw with the same physics the server used. */
export function LaneView({ lane, cleared, landed, aiming }: {
  lane: Pick<Lane, "color" | "stand" | "aim" | "throws">;
  cleared: number;
  landed: number;
  /** Show the ball and target guide before a throw. */
  aiming: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playing = useRef<{ index: number; startedAt: number; roll: Roll; lastHit: number } | null>(null);
  const { throws, color } = lane;

  const onFrame = useEffectEvent((now: number, reduceMotion: boolean) => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const rack = rackBefore(throws, cleared);
    const current = throws[cleared];
    if (!current) playing.current = null;
    else if (playing.current?.index !== cleared) {
      playing.current = { index: cleared, startedAt: now, roll: newRoll(current, rack), lastHit: 0 };
      play("roll");
    }
    const show = playing.current;
    if (show) {
      const { roll } = show;
      const before = roll.pins.filter((p) => p.down).length;
      while (!roll.over && roll.steps * STEP_MS < now - show.startedAt) stepRoll(roll);
      if (roll.pins.filter((p) => p.down).length > before && now - show.lastHit > HIT_GAP_MS) {
        show.lastHit = now;
        play("pin");
      }
    }

    const style = getComputedStyle(canvas);
    const distance = Math.max(0, Math.min(LANE.headPin, show?.roll.ball.y ?? 0));
    const project = camera(reduceMotion ? 0 : distance * 0.34);
    const paint: Paint = { g, project, css: (variable) => style.getPropertyValue(variable).trim() };
    g.setTransform(width / 100, 0, 0, height / 90, 0, 0);
    drawBoards(paint);

    if (!show && aiming) {
      g.save();
      g.strokeStyle = paint.css(`--player-${color}`);
      g.lineWidth = 1;
      g.setLineDash([3, 3]);
      g.beginPath();
      const start = project(lane.stand, 0);
      const target = project(lane.aim, LANE.headPin);
      g.moveTo(start.x, start.y);
      g.lineTo(target.x, target.y);
      g.stroke();
      g.restore();
    }
    const pins: Pick<PinBody, "x" | "y" | "index">[] = show
      ? show.roll.pins
      : PINS.map((pin, index) => ({ ...pin, index })).filter((pin) => isStanding(rack, pin.index));
    // Knocked pins are swept off once the score is up.
    const swept = show?.roll.over ? now - show.startedAt - show.roll.steps * STEP_MS : 0;
    const ball = show?.roll.ball ?? (aiming ? { x: lane.stand, y: 0 } : null);
    // Draw from back to front so the ball passes behind pins on impact.
    const bodies = ball ? [...pins, ball] : [...pins];
    for (const body of bodies.sort((a, b) => b.y - a.y)) {
      if (!("index" in body)) {
        drawBall(paint, color, body.x, body.y, !!show?.roll.ball.gutter);
        continue;
      }
      const pin = body as Pick<PinBody, "x" | "y" | "index">;
      const down = "down" in pin && pin.down;
      drawPin(paint, pin, PINS[pin.index], down ? 1 - Math.min(1, Math.max(0, (swept - 500) / 400)) : 1);
    }
  });

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = requestAnimationFrame(function loop(now) {
      onFrame(now, motion.matches);
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const shown = landed > cleared ? throwName(throws, cleared) : null;
  useEffect(() => {
    if (shown === "Strike!") play("strike");
    else if (shown === "Spare!") play("milestone");
  }, [shown]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl" style={{ paddingBottom: `${100 / LANE_ASPECT}%` }}>
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 size-full" />
      {shown ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span
            className={
              shown.length === 1
                ? "anim-slam rounded-xl bg-card px-3 py-1 text-4xl font-extrabold"
                : "anim-slam rounded-xl bg-card px-2 py-1 text-sm font-extrabold tracking-tight sm:px-3 sm:text-2xl"
            }
          >
            {shown}
          </span>
        </div>
      ) : null}
    </div>
  );
}
