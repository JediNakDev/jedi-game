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

// The view, in the lane's own inches.
const VIEW = { left: -32, width: 64, top: 203, height: 218 };
export const LANE_ASPECT = VIEW.width / VIEW.height;
/** Hits closer together than this share a sound. */
const HIT_GAP_MS = 45;

let shapes: { pin: Path2D; band: Path2D } | null = null;

type Paint = { g: CanvasRenderingContext2D; css: (variable: string) => string };

function drawBoards({ g, css }: Paint) {
  const { halfWidth, gutter, end } = LANE;
  const outer = halfWidth + gutter;
  g.fillStyle = css("--lane-gutter");
  g.fillRect(-outer, -VIEW.top, outer * 2, VIEW.top);
  g.fillStyle = css("--lane-wood");
  g.fillRect(-outer, 0, outer * 2, 20);
  g.fillRect(-halfWidth, -end, halfWidth * 2, end);
  g.fillStyle = css("--lane-seam");
  for (let x = -halfWidth + 6; x < halfWidth; x += 6) g.fillRect(x - 0.15, -end, 0.3, end + 20);
  // The arrows players aim over.
  for (const i of [-2, -1, 0, 1, 2]) {
    const y = -52 + Math.abs(i) * -6 + 12;
    g.beginPath();
    g.moveTo(i * 7, y - 4);
    g.lineTo(i * 7 + 1.4, y);
    g.lineTo(i * 7 - 1.4, y);
    g.fill();
  }
  g.fillStyle = css("--player-red");
  g.fillRect(-halfWidth, -0.4, halfWidth * 2, 0.8);
}

/** Draws a pin where it is, toppling the way it was hit. */
function drawPin({ g, css }: Paint, pin: { x: number; y: number }, home: { x: number; y: number }, fade: number) {
  shapes ??= { pin: new Path2D(PIN_SHAPE), band: new Path2D(PIN_BAND) };
  const dx = pin.x - home.x;
  const dy = pin.y - home.y;
  const tilt = Math.min(1, Math.hypot(dx, dy) / 6);
  // Falling pins drop into the pit behind the lane.
  const alpha = fade * Math.min(1, Math.max(0, (LANE.end + 6 - pin.y) / 8));
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  g.translate(pin.x, -pin.y);
  g.rotate(Math.atan2(dx, dy) * tilt);
  g.fillStyle = css("--pin");
  g.fill(shapes.pin);
  g.strokeStyle = css("--pin-edge");
  g.lineWidth = 0.5;
  g.stroke(shapes.pin);
  g.fillStyle = css("--player-red");
  g.fill(shapes.band);
  g.restore();
}

function drawBall({ g, css }: Paint, color: PlayerColor, x: number, y: number) {
  const alpha = Math.min(1, Math.max(0, (LANE.end + 4 - y) / 8));
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, -y);
  g.beginPath();
  g.arc(0, 0, BALL_RADIUS, 0, Math.PI * 2);
  g.fillStyle = css(`--player-${color}`);
  g.fill();
  g.clip();
  // The finger holes come around as the ball rolls.
  const turn = y / BALL_RADIUS + 0.6;
  if (Math.cos(turn) > 0) {
    g.fillStyle = "#1d1b3f";
    const up = -Math.sin(turn) * BALL_RADIUS;
    for (const [hx, hy] of [
      [-0.9, -0.9],
      [0.9, -0.9],
      [0, 0.8],
    ]) {
      g.beginPath();
      g.arc(hx, up + hy, 0.55, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = "rgb(255 255 255 / 0.45)";
  g.beginPath();
  g.arc(-1.6, -1.8, 1, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** One player's lane, pins at the top. Replays each throw with the same physics the server used. */
export function LaneView({ lane, cleared, landed, aiming }: {
  lane: Pick<Lane, "color" | "stand" | "aim" | "throws">;
  cleared: number;
  landed: number;
  /** Whether to show where the player stands and aims. */
  aiming: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playing = useRef<{ index: number; startedAt: number; roll: Roll; lastHit: number } | null>(null);
  const { throws, color } = lane;

  const onFrame = useEffectEvent((now: number) => {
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
    const paint: Paint = { g, css: (variable) => style.getPropertyValue(variable) };
    const scale = width / VIEW.width;
    g.setTransform(scale, 0, 0, scale, -VIEW.left * scale, VIEW.top * scale);
    g.clearRect(VIEW.left, -VIEW.top, VIEW.width, VIEW.height);
    drawBoards(paint);

    if (!show && aiming) {
      g.save();
      g.strokeStyle = paint.css(`--player-${color}`);
      g.lineWidth = 1;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(lane.stand, -BALL_RADIUS - 1);
      g.lineTo(lane.aim, -LANE.headPin + 5);
      g.stroke();
      g.restore();
    }
    const pins: Pick<PinBody, "x" | "y" | "index">[] = show
      ? show.roll.pins
      : PINS.map((pin, index) => ({ ...pin, index })).filter((pin) => isStanding(rack, pin.index));
    // Knocked pins are swept off once the score is up.
    const swept = show?.roll.over ? now - show.startedAt - show.roll.steps * STEP_MS : 0;
    const ball = show?.roll.ball ?? (aiming ? { x: lane.stand, y: 0 } : null);
    if (ball && show?.roll.ball.gutter) drawBall(paint, color, ball.x, ball.y);
    for (const pin of [...pins].sort((a, b) => b.y - a.y)) {
      const down = "down" in pin && pin.down;
      drawPin(paint, pin, PINS[pin.index], down ? 1 - Math.min(1, Math.max(0, (swept - 500) / 400)) : 1);
    }
    if (ball && !show?.roll.ball.gutter) drawBall(paint, color, ball.x, ball.y);
  });

  useEffect(() => {
    let frame = requestAnimationFrame(function loop(now) {
      onFrame(now);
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
    <div className="relative w-full overflow-hidden rounded-lg" style={{ aspectRatio: LANE_ASPECT }}>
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
