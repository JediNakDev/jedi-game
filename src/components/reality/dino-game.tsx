"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from "react";
import {
  DINO,
  TICKS_PER_SECOND,
  CACTUS,
  newRun,
  scoreOf,
  step,
  type Run,
} from "../../../convex/lib/dinoRun";
import type { PlayerColor } from "../../../convex/lib/reality";
import { Confetti } from "@/components/confetti";
import { play } from "@/lib/sound";
import { SPRITES, inkVariable, spritePaths, type SpriteName } from "./sprites";

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** After a stall (a hidden tab, a slow frame) carry on from there instead of racing to catch up. */
const MAX_FRAME_MS = 100;
/** Ignore jumps right after a crash: that's the player still jumping, not asking to go again. */
const RESTART_LOCK_MS = 900;
const COUNTDOWN_MS = 3000;
const MILESTONE = 100;
/** One player gets a tall lane. Two or three get lanes just high enough to jump in. */
const SOLO_LANE = { height: 280, ground: 236 };
const SHARED_LANE = { height: 184, ground: 160 };
/** World units across, on phones and on anything wider. Obstacles appear past the wider one. */
const NARROW_VIEW = 420;
const WIDE_VIEW = 850;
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

export type Player = {
  /** The player's phone, or null for the screen's own keyboard. */
  id: string | null;
  name: string;
  color: PlayerColor;
  best: number;
};
export type FinishedRun = { padId?: string; jumpTicks: number[]; ticks: number };
export type DinoGameHandle = { jump: (id: string | null) => void };

type Racer = {
  player: Player;
  state: Run;
  jumpTicks: number[];
  jumpNext: boolean;
  /** Whether the player's phone jumped, not just the keyboard. */
  byPhone: boolean;
};
type Round = { run: number; startsAt: number; racers: Racer[] };
type Phase = "ready" | "countdown" | "running" | "over";

const paths = new Map<SpriteName, [Parameters<typeof inkVariable>[0], Path2D][]>();
type Paint = { g: CanvasRenderingContext2D; css: (variable: string) => string; font: string };

function drawSprite({ g, css }: Paint, name: SpriteName, color: PlayerColor, x: number, y: number, w: number) {
  if (!paths.has(name)) paths.set(name, spritePaths(name).map(([ink, d]) => [ink, new Path2D(d)]));
  const scale = w / SPRITES[name][0].length;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  for (const [ink, path] of paths.get(name)!) {
    g.fillStyle = css(inkVariable(ink, color));
    g.fill(path);
  }
  g.restore();
}

/** Draws one player's lane with its top left corner at the origin. */
function drawLane(
  paint: Paint,
  { player, state, sprite }: { player: Player; state: Run; sprite: SpriteName },
  {
    width,
    lane,
    ahead,
    shared,
    faded,
  }: { width: number; lane: typeof SOLO_LANE; ahead: number; shared: boolean; faded: boolean },
) {
  const { g, css, font } = paint;
  const { ground } = lane;
  // Between ticks, show things where they're heading, so fast displays look smooth.
  const distance = state.distance + state.speed * ahead;
  g.fillStyle = css("--dino-cloud");
  for (const [x, y, w] of CLOUDS) {
    const left = ((((x - distance * 0.12) % CLOUD_LOOP) + CLOUD_LOOP) % CLOUD_LOOP) - 100;
    g.fillRect(left, y, w, 12);
    g.fillRect(left + w * 0.18, y - 10, w * 0.5, 10);
  }

  g.fillStyle = css("--muted-foreground");
  g.fillRect(0, ground - 2, width, 2);
  g.globalAlpha = 0.5;
  for (const [x, depth, w] of PEBBLES) {
    if (ground + depth + 4 > lane.height) continue;
    const left = ((((x - distance) % PEBBLE_LOOP) + PEBBLE_LOOP) % PEBBLE_LOOP) - 30;
    g.fillRect(left, ground + depth, w, 2);
  }
  // In a shared round, a lane fades once its player is out, unless they won.
  g.globalAlpha = faded ? 0.45 : 1;

  for (const o of state.obstacles) {
    const { w, h } = CACTUS[o.kind];
    for (let i = 0; i < o.count; i++) {
      drawSprite(paint, o.kind, player.color, o.x - state.speed * ahead + i * w, ground - h, w);
    }
  }
  const y = Math.max(0, state.y + state.vy * ahead);
  drawSprite(paint, sprite, player.color, DINO.x, ground - DINO.h - y, DINO.w);
  g.globalAlpha = 1;

  const digits = (n: number) => String(n).padStart(5, "0");
  const size = shared ? 16 : 20;
  const top = shared ? 12 : 18;
  g.font = `800 ${size}px ${font}`;
  g.textBaseline = "top";
  g.textAlign = "right";
  g.fillStyle = css("--foreground");
  g.fillText(digits(scoreOf(state)), width - 20, top);
  const scoreWidth = g.measureText("00000").width + 14;
  if (player.best > 0 && (!shared || width > 600)) {
    g.fillStyle = css("--muted-foreground");
    g.fillText(`Best ${digits(player.best)}`, width - 20 - scoreWidth, top);
  }
  if (shared) {
    // Right of the dino, which jumps up to the top of its lane.
    const left = DINO.x + DINO.w + 20;
    g.textAlign = "left";
    g.fillStyle = css(`--player-${player.color}`);
    g.fillRect(left, top + 1, 12, 12);
    g.fillStyle = css("--foreground");
    g.fillText(player.name, left + 20, top, width > 600 ? 320 : width - left - 40 - scoreWidth);
  }
}

/** The players who got furthest. More than one means a tie. */
function leadersOf(racers: Racer[]) {
  const furthest = Math.max(...racers.map((r) => r.state.tick));
  return racers.filter((r) => r.state.tick === furthest).map((r) => r.player);
}

/**
 * The running dinosaurs, one lane each. Everyone gets the same cacti at the
 * same moment, from the round's seed, at 60 ticks a second. It reports the
 * ticks each player jumped on, which the server replays.
 *
 * Alone, a jump starts the run. With two or three players, the first jump
 * says you're ready, and a countdown starts once everyone is.
 */
export function DinoGame({
  ref,
  players,
  run,
  seed,
  hint,
  onReady,
  onBegin,
  onOut,
  onFinish,
}: {
  ref: Ref<DinoGameHandle>;
  /** Who's in the next round: one to three. */
  players: Player[];
  /** The next round to play, and its seed. */
  run: number;
  seed: number;
  /** How to start, shown before the first round and after each. */
  hint: { ready: string; over: string };
  onReady: (id: string) => void;
  onBegin: (run: number, padIds: string[]) => void;
  onOut: (id: string) => void;
  /** Rejects if the round wasn't saved; its seed is then played again. */
  onFinish: (run: number, runs: FinishedRun[]) => Promise<unknown>;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const round = useRef<Round | null>(null);
  const lastRun = useRef<number | null>(null);
  const endedAt = useRef(-Infinity);
  const ready = useRef(new Set<string>());
  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(3);
  /** The players in the round on show, and how it ended. */
  const [shown, setShown] = useState<{ players: Player[]; leaders: Player[]; score: number } | null>(null);

  const waiting = phase === "ready" || phase === "over";
  // The last round stays up until someone new joins, who then needs a lane. Its result stays.
  const lineUp =
    phase === "ready" || !shown || (phase === "over" && players.some((p) => !shown.players.some((q) => q.id === p.id)));
  const lanes = lineUp ? players.length : shown.players.length;

  /** Wait for the crash to sink in, and for the server to deal the next round. */
  const canStart = () => performance.now() - endedAt.current >= RESTART_LOCK_MS && lastRun.current !== run;

  function start(countdown: boolean) {
    round.current = {
      run,
      startsAt: performance.now() + (countdown ? COUNTDOWN_MS : 0),
      racers: players.map((player) => ({ player, state: newRun(seed), jumpTicks: [], jumpNext: false, byPhone: false })),
    };
    lastRun.current = run;
    ready.current.clear();
    setShown({ players, leaders: [], score: 0 });
    setPhase(countdown ? "countdown" : "running");
    if (countdown) {
      setCount(3);
      play("tick");
    }
    onBegin(run, players.flatMap((p) => p.id ?? []));
  }

  function jump(id: string | null) {
    if (waiting) {
      if (performance.now() - endedAt.current < RESTART_LOCK_MS) return;
      if (players.length > 1) {
        if (id === null) {
          if (canStart()) start(true);
        } else if (!ready.current.has(id) && players.some((p) => p.id === id)) {
          ready.current.add(id);
          play("submit");
          onReady(id);
        }
        return;
      }
      if (!canStart()) return;
      start(false);
    }
    const current = round.current;
    if (!current || performance.now() < current.startsAt) return;
    // The keyboard can jump for a lone player, but not for one of several.
    const racer =
      current.racers.length === 1 && (id === null || current.racers[0].player.id === id)
        ? current.racers[0]
        : current.racers.find((r) => id !== null && r.player.id === id);
    if (!racer) return;
    racer.jumpNext = true;
    if (id !== null) racer.byPhone = true;
  }
  useImperativeHandle(ref, () => ({ jump }));

  // Once the lanes are laid out, bring them all into view.
  useEffect(() => {
    if (!waiting) boxRef.current?.scrollIntoView({ block: "nearest" });
  }, [waiting]);

  /** Moves everyone still running forward one tick. Returns whether the round is over. */
  function tick({ run: playedRun, racers }: Round) {
    const running = racers.filter((r) => !r.state.over);
    const score = Math.max(...running.map((r) => scoreOf(r.state)));
    for (const racer of running) {
      const { state } = racer;
      const jumps = state.jumps;
      if (racer.jumpNext) racer.jumpTicks.push(state.tick);
      step(state, racer.jumpNext);
      racer.jumpNext = false;
      if (state.jumps > jumps) play("jump");
      if (!state.over) continue;
      play("crash");
      if (racers.length > 1 && racer.player.id !== null) onOut(racer.player.id);
    }
    const now = Math.max(...running.map((r) => scoreOf(r.state)));
    if (Math.floor(now / MILESTONE) > Math.floor(score / MILESTONE)) play("milestone");
    if (racers.some((r) => !r.state.over)) return false;

    endedAt.current = performance.now();
    const leaders = leadersOf(racers);
    if (racers.length > 1) play(leaders.length === 1 ? "win" : "draw", 0.35);
    setShown({ players: racers.map((r) => r.player), leaders, score: now });
    setPhase("over");
    onFinish(
      playedRun,
      racers.map(({ player, state, jumpTicks, byPhone }) => ({
        // A lone run played on the keyboard belongs to the screen, phone or not.
        padId: player.id !== null && (byPhone || racers.length > 1) ? player.id : undefined,
        jumpTicks,
        ticks: state.tick,
      })),
    ).catch(() => {
      lastRun.current = null;
    });
    return true;
  }

  const onFrame = useEffectEvent((elapsed: number, carry: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(canvas.clientWidth * ratio);
    const pixelHeight = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    // Someone leaving can also make everyone who's left ready, so check here.
    if (waiting && players.length > 1 && players.every((p) => p.id && ready.current.has(p.id)) && canStart()) {
      start(true);
    }

    const current = round.current;
    let left = 0;
    if (current && (phase === "countdown" || phase === "running")) {
      const wait = current.startsAt - performance.now();
      if (wait > 0) {
        const next = Math.ceil(wait / 1000);
        if (next !== count && next <= 3) {
          setCount(next);
          play("tick");
        }
      } else {
        if (phase === "countdown") {
          setPhase("running");
          play("start");
        }
        left = carry + Math.min(elapsed, MAX_FRAME_MS);
        while (left >= TICK_MS) {
          left -= TICK_MS;
          if (tick(current)) break;
        }
      }
    }

    const g = canvas.getContext("2d");
    if (!g || pixelHeight === 0) return left;
    const style = getComputedStyle(canvas);
    const paint: Paint = { g, css: (variable) => style.getPropertyValue(variable), font: style.fontFamily };
    const onShow: { player: Player; state: Run }[] =
      lineUp || !current ? players.map((player) => ({ player, state: newRun(0) })) : current.racers;
    const shared = onShow.length > 1;
    const winners = phase === "over" && !lineUp && shown ? shown.leaders : [];
    const lane = shared ? SHARED_LANE : SOLO_LANE;
    const scale = pixelHeight / (lane.height * onShow.length);
    const width = pixelWidth / scale;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, width, lane.height * onShow.length);
    onShow.forEach(({ player, state }, i) => {
      g.save();
      g.beginPath();
      g.rect(0, i * lane.height, width, lane.height);
      g.clip();
      g.translate(0, i * lane.height);
      if (i % 2 === 1) {
        g.globalAlpha = 0.45;
        g.fillStyle = paint.css("--muted");
        g.fillRect(0, 0, width, lane.height);
        g.globalAlpha = 1;
      }
      const moving = state.tick > 0 && !state.over;
      const sprite: SpriteName = state.crashed
        ? "crashed"
        : !moving || state.y > 0
          ? "stand"
          : state.tick % 12 < 6
            ? "stepA"
            : "stepB";
      const faded = shared && state.crashed && !winners.includes(player);
      drawLane(paint, { player, state, sprite }, { width, lane, ahead: moving ? left / TICK_MS : 0, shared, faded });
      g.restore();
    });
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
    if (!e.repeat) jump(null);
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const height = lanes > 1 ? SHARED_LANE.height * lanes : SOLO_LANE.height;
  const wonBy = phase === "over" && shown && shown.players.length > 1 ? shown.leaders : null;
  const title =
    phase !== "over" || !shown
      ? "Ready to run?"
      : !wonBy
        ? `Crashed at ${shown.score}`
        : wonBy.length === 1
          ? `${wonBy[0].name} wins!`
          : "It's a tie!";

  return (
    <div
      ref={boxRef}
      className="relative mx-auto aspect-(--narrow) w-full scroll-my-4 touch-manipulation overflow-hidden rounded-2xl bg-card select-none after:pointer-events-none after:absolute after:inset-0 after:rounded-2xl after:shadow-[inset_0_0_0_1px_var(--border)] sm:aspect-(--wide) sm:max-w-[max(24rem,calc((100dvh-2rem)*var(--wide)))]"
      style={{ "--narrow": NARROW_VIEW / height, "--wide": WIDE_VIEW / height } as CSSProperties}
      onPointerDown={(e) => {
        if (e.button === 0) jump(null);
      }}
    >
      <canvas ref={canvasRef} role="img" aria-label="Dino Run" className="absolute inset-0 size-full" />
      {wonBy?.length === 1 ? <Confetti key={shown?.score} /> : null}
      {phase === "countdown" ? (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center">
          <span key={count} className="anim-slam text-8xl font-extrabold tabular-nums sm:text-9xl">
            {count}
          </span>
        </div>
      ) : waiting ? (
        <div
          className={
            lanes > 1
              ? "pointer-events-none absolute inset-0 grid place-items-center p-4"
              : "pointer-events-none absolute inset-x-0 top-[24%] grid place-items-center px-4"
          }
        >
          <div
            key={phase}
            role="status"
            className={
              lanes > 1
                ? "anim-rise flex max-w-full flex-col items-center gap-1 rounded-2xl bg-card/95 px-4 py-2.5 sm:px-6 sm:py-4 text-center shadow-[inset_0_0_0_1px_var(--border)]"
                : "anim-rise flex max-w-full flex-col items-center gap-1 text-center"
            }
          >
            <p className="max-w-full text-2xl font-extrabold tracking-tight break-words sm:text-4xl">{title}</p>
            <p className="text-sm font-medium text-muted-foreground sm:text-lg">{lineUp ? hint.ready : hint[phase]}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
