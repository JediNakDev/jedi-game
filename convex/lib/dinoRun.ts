// Dino Run's rules, shared by the server and the browser. A run is a pure
// function of its seed and the ticks the player jumped on, so the browser can
// play it at full speed and the server can replay it to work out the score.
// Only use operations every JavaScript engine rounds the same way: + - * /,
// Math.floor and Math.imul.

export const TICKS_PER_SECOND = 60;
/** The ground line, in world units below the top of the view. */
export const GROUND_Y = 236;
export const VIEW_HEIGHT = 280;
export const DINO = { x: 48, w: 44, h: 48 };
/** Obstacles appear here, past the right edge of the widest view. */
const SPAWN_X = 920;

const GRAVITY = 0.6;
const JUMP_SPEED = 11.5;
const START_SPEED = 5.5;
const MAX_SPEED = 12;
const SPEED_UP = 0.0012;
/** A jump asked for this many ticks before landing still counts. */
const JUMP_BUFFER = 8;
/** Ticks between obstacles: enough to land, lower the phone and lift it again. */
const MIN_GAP_TICKS = 62;
const EXTRA_GAP_TICKS = 66;
/** Hitboxes are smaller than the drawings, so near misses are misses. */
const DINO_INSET = 9;
const CACTUS_INSET = 3;
const UNITS_PER_POINT = 40;

/** Runs stop here, so the server never replays more than ten minutes. */
export const MAX_TICKS = 10 * 60 * TICKS_PER_SECOND;

export type CactusKind = "small" | "tall";
export const CACTUS: Record<CactusKind, { w: number; h: number }> = {
  small: { w: 18, h: 36 },
  tall: { w: 26, h: 52 },
};

export type Obstacle = { x: number; kind: CactusKind; count: number };

export type Run = {
  tick: number;
  speed: number;
  distance: number;
  /** Height above the ground. */
  y: number;
  vy: number;
  buffer: number;
  obstacles: Obstacle[];
  /** World units until the next obstacle appears. */
  untilNext: number;
  cleared: number;
  jumps: number;
  crashed: boolean;
  over: boolean;
  rng: number;
};

export function newRun(seed: number): Run {
  return {
    tick: 0,
    speed: START_SPEED,
    distance: 0,
    y: 0,
    vy: 0,
    buffer: 0,
    obstacles: [],
    untilNext: 0,
    cleared: 0,
    jumps: 0,
    crashed: false,
    over: false,
    rng: seed | 0,
  };
}

/** The next random number in [0, 1), by mulberry32. */
function random(run: Run) {
  run.rng = (run.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(run.rng ^ (run.rng >>> 15), 1 | run.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const obstacleWidth = (o: Obstacle) => CACTUS[o.kind].w * o.count;
export const scoreOf = (run: Run) => Math.floor(run.distance / UNITS_PER_POINT);

function spawn(run: Run) {
  const kind: CactusKind = random(run) < 0.6 ? "small" : "tall";
  // Wider clumps come in once the player has warmed up.
  const most = run.cleared < 3 ? 1 : kind === "small" ? 3 : 2;
  const obstacle = { x: SPAWN_X, kind, count: 1 + Math.floor(random(run) * most) };
  run.obstacles.push(obstacle);
  run.untilNext = obstacleWidth(obstacle) + run.speed * (MIN_GAP_TICKS + random(run) * EXTRA_GAP_TICKS);
}

function hits(run: Run, o: Obstacle) {
  const overlaps =
    o.x + CACTUS_INSET < DINO.x + DINO.w - DINO_INSET && o.x + obstacleWidth(o) - CACTUS_INSET > DINO.x + DINO_INSET;
  return overlaps && run.y < CACTUS[o.kind].h - CACTUS_INSET;
}

/** Moves the run forward one tick, in place. `jump` is whether the player asked to jump on it. */
export function step(run: Run, jump: boolean) {
  if (run.over) return;
  run.tick++;
  run.speed = run.speed + SPEED_UP < MAX_SPEED ? run.speed + SPEED_UP : MAX_SPEED;
  run.distance += run.speed;

  run.buffer = jump ? JUMP_BUFFER : run.buffer > 0 ? run.buffer - 1 : 0;
  if (run.buffer > 0 && run.y === 0) {
    run.vy = JUMP_SPEED;
    run.buffer = 0;
    run.jumps++;
  }
  if (run.vy !== 0 || run.y > 0) {
    run.y += run.vy;
    run.vy -= GRAVITY;
    if (run.y <= 0) {
      run.y = 0;
      run.vy = 0;
    }
  }

  for (const o of run.obstacles) o.x -= run.speed;
  while (run.obstacles.length > 0 && run.obstacles[0].x + obstacleWidth(run.obstacles[0]) < 0) {
    run.obstacles.shift();
    run.cleared++;
  }
  run.untilNext -= run.speed;
  if (run.untilNext <= 0) spawn(run);

  run.crashed = run.obstacles.some((o) => hits(run, o));
  run.over = run.crashed || run.tick >= MAX_TICKS;
}

/**
 * Plays a whole run from its seed and the ticks the player asked to jump on
 * (0 is the first). Returns null if the jumps aren't a finished run.
 */
export function replay(seed: number, jumpTicks: number[], ticks: number): Run | null {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS) return null;
  const run = newRun(seed);
  let next = 0;
  while (!run.over && run.tick < ticks) {
    const jump = jumpTicks[next] === run.tick;
    if (jump) next++;
    step(run, jump);
  }
  return run.over && run.tick === ticks && next === jumpTicks.length ? run : null;
}
