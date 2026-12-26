"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type Ref } from "react";
import {
  DINO,
  GROUND_Y,
  TICKS_PER_SECOND,
  VIEW_HEIGHT,
  CACTUS,
  newRun,
  scoreOf,
  step,
  type Run,
} from "../../../convex/lib/dinoRun";
import { play } from "@/lib/sound";
import { COLORS, SPRITES, spritePaths, type SpriteName } from "./sprites";

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** After a stall (a hidden tab, a slow frame) carry on from there instead of racing to catch up. */
const MAX_FRAME_MS = 100;
/** Ignore jumps right after a crash: that's the player still jumping, not asking to go again. */
const RESTART_LOCK_MS = 900;
const MILESTONE = 100;
/** Clouds as [x, y, width], drifting slower than the ground and repeating every CLOUD_LOOP. */
const CLOUD_LOOP = 1100;
const CLOUDS = [
  [80, 62, 74],
  [430, 34, 96],
  [790, 78, 62],
];
/** Pebbles as [x, depth, width] along the ground. */
const PEBBLE_LOOP = 1040;
const PEBBLES = [
  [20, 12, 14],
  [130, 24, 6],
  [210, 9, 8],
  [330, 18, 20],
  [450, 28, 8],
  [560, 11, 10],
  [650, 22, 16],
  [770, 14, 6],
  [880, 26, 12],
  [980, 10, 18],
];

export type FinishedRun = { run: number; jumpTicks: number[]; ticks: number; byPhone: boolean };
export type JumpSource = "phone" | "screen";
export type DinoGameHandle = { jump: (source: JumpSource) => void };

type Live = {
  state: Run;
  run: number;
  jumpTicks: number[];
  jumpNext: boolean;
  byPhone: boolean;
};

const sprites = new Map<SpriteName, [string, Path2D][]>();
function drawSprite(g: CanvasRenderingContext2D, color: (name: string) => string, name: SpriteName, x: number, y: number, w: number) {
  if (!sprites.has(name)) {
    sprites.set(name, spritePaths(name).map(([ink, d]) => [COLORS[ink], new Path2D(d)]));
  }
  g.save();
  g.translate(x, y);
  g.scale(w / SPRITES[name][0].length, w / SPRITES[name][0].length);
  for (const [variable, path] of sprites.get(name)!) {
    g.fillStyle = color(variable);
    g.fill(path);
  }
  g.restore();
}

function draw(canvas: HTMLCanvasElement, run: Run, best: number, ahead: number, sprite: SpriteName) {
  const g = canvas.getContext("2d")!;
  const style = getComputedStyle(canvas);
  const color = (name: string) => style.getPropertyValue(name);
  const scale = canvas.height / VIEW_HEIGHT;
  const width = canvas.width / scale;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, width, VIEW_HEIGHT);

  // Between ticks, show things where they're heading, so fast displays look smooth.
  const distance = run.distance + run.speed * ahead;
  g.fillStyle = color("--dino-cloud");
  for (const [x, y, w] of CLOUDS) {
    const left = ((((x - distance * 0.12) % CLOUD_LOOP) + CLOUD_LOOP) % CLOUD_LOOP) - 100;
    g.fillRect(left, y, w, 12);
    g.fillRect(left + w * 0.18, y - 10, w * 0.5, 10);
  }

  g.fillStyle = color("--muted-foreground");
  g.fillRect(0, GROUND_Y - 2, width, 2);
  g.globalAlpha = 0.5;
  for (const [x, depth, w] of PEBBLES) {
    const left = ((((x - distance) % PEBBLE_LOOP) + PEBBLE_LOOP) % PEBBLE_LOOP) - 30;
    g.fillRect(left, GROUND_Y + depth, w, 2);
  }
  g.globalAlpha = 1;

  for (const o of run.obstacles) {
    const { w, h } = CACTUS[o.kind];
    for (let i = 0; i < o.count; i++) drawSprite(g, color, o.kind, o.x - run.speed * ahead + i * w, GROUND_Y - h, w);
  }
  const y = Math.max(0, run.y + run.vy * ahead);
  drawSprite(g, color, sprite, DINO.x, GROUND_Y - DINO.h - y, DINO.w);

  const digits = (n: number) => String(n).padStart(5, "0");
  g.font = `800 20px ${style.fontFamily}`;
  g.textAlign = "right";
  g.textBaseline = "top";
  g.fillStyle = color("--foreground");
  g.fillText(digits(scoreOf(run)), width - 20, 18);
  if (best > 0) {
    g.fillStyle = color("--muted-foreground");
    g.fillText(`Best ${digits(best)}`, width - 92, 18);
  }
}

/**
 * The running dinosaur. It plays the run its seed describes at 60 ticks a
 * second and reports the ticks the player jumped on, which the server replays.
 */
export function DinoGame({
  ref,
  run,
  seed,
  best,
  hint,
  onBegin,
  onFinish,
}: {
  ref: Ref<DinoGameHandle>;
  /** The next run to play, and its seed. */
  run: number;
  seed: number;
  best: number;
  /** How to jump, shown before the first run and after a crash. */
  hint: { ready: string; over: string };
  onBegin: (run: number) => void;
  /** Rejects if the run wasn't saved; its seed is then played again. */
  onFinish: (finished: FinishedRun) => Promise<unknown>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live | null>(null);
  const lastRun = useRef<number | null>(null);
  const crashedAt = useRef(-Infinity);
  const [phase, setPhase] = useState<"ready" | "running" | "over">("ready");
  const [score, setScore] = useState(0);

  function jump(source: JumpSource) {
    const now = performance.now();
    if (!live.current || live.current.state.over) {
      // Wait for the crash to sink in, and for the server to deal the next run.
      if (now - crashedAt.current < RESTART_LOCK_MS || lastRun.current === run) return;
      live.current = { state: newRun(seed), run, jumpTicks: [], jumpNext: false, byPhone: false };
      lastRun.current = run;
      setPhase("running");
      onBegin(run);
    }
    live.current.jumpNext = true;
    if (source === "phone") live.current.byPhone = true;
  }
  useImperativeHandle(ref, () => ({ jump }));

  function tick(game: Live) {
    const { state } = game;
    const before = { jumps: state.jumps, score: scoreOf(state) };
    if (game.jumpNext) game.jumpTicks.push(state.tick);
    step(state, game.jumpNext);
    game.jumpNext = false;

    if (state.jumps > before.jumps) play("jump");
    if (Math.floor(scoreOf(state) / MILESTONE) > Math.floor(before.score / MILESTONE)) play("milestone");
    if (!state.over) return;
    play("crash");
    crashedAt.current = performance.now();
    setPhase("over");
    setScore(scoreOf(state));
    onFinish({ run: game.run, jumpTicks: game.jumpTicks, ticks: state.tick, byPhone: game.byPhone }).catch(() => {
      lastRun.current = null;
    });
  }

  const onFrame = useEffectEvent((elapsed: number, carry: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const game = live.current;
    let left = 0;
    if (game && !game.state.over) {
      left = carry + Math.min(elapsed, MAX_FRAME_MS);
      while (left >= TICK_MS && !game.state.over) {
        tick(game);
        left -= TICK_MS;
      }
    }
    const state = game?.state ?? newRun(0);
    const sprite: SpriteName = state.crashed
      ? "crashed"
      : !game || state.over || state.y > 0
        ? "stand"
        : state.tick % 12 < 6
          ? "stepA"
          : "stepB";
    draw(canvas, state, best, state.over || !game ? 0 : left / TICK_MS, sprite);
    return left;
  });

  useEffect(() => {
    let last = performance.now();
    let carry = 0;
    let frame = requestAnimationFrame(function loop(now) {
      carry = onFrame(Math.max(0, now - last), carry);
      last = now;
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== " " && e.key !== "ArrowUp") return;
    // Space still presses a focused button, and types in a field.
    if (e.target instanceof Element && e.target.closest("button, a, input, [role=dialog]")) return;
    e.preventDefault();
    if (!e.repeat) jump("screen");
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <div
      className="relative aspect-3/2 touch-manipulation overflow-hidden rounded-2xl bg-card select-none after:pointer-events-none after:absolute after:inset-0 after:rounded-2xl after:shadow-[inset_0_0_0_1px_var(--border)] sm:aspect-3/1"
      onPointerDown={(e) => {
        if (e.button === 0) jump("screen");
      }}
    >
      <canvas ref={canvasRef} role="img" aria-label="Dino Run" className="absolute inset-0 size-full" />
      {phase === "running" ? null : (
        <div
          key={phase}
          role="status"
          className="anim-rise pointer-events-none absolute inset-x-0 top-[24%] flex flex-col items-center gap-1 px-4 text-center"
        >
          <p className="text-2xl font-extrabold tracking-tight sm:text-4xl">
            {phase === "over" ? `Crashed at ${score}` : "Ready to run?"}
          </p>
          <p className="text-sm font-medium text-muted-foreground sm:text-lg">{hint[phase]}</p>
        </div>
      )}
    </div>
  );
}
