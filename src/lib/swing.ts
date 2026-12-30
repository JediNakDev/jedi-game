// Turns a phone's motion sensors into a bowling throw. The player holds the
// ball on the screen, swings their arm and lets go. How hard they swung is the
// speed, and turning the wrist on the way is the spin.

import type { MotionSample } from "./jump-detector";

export type Swing = { speed: number; spin: number };

/** Only the end of the swing counts, so the way back doesn't. */
const SWING_MS = 700;
const TWIST_MS = 350;
/** The hardest pull felt, in m/s2 without gravity: below the first isn't a swing, the second is full speed. */
const WEAKEST = 6;
const STRONGEST = 34;
/** Degrees of wrist turn that start to spin the ball, and that spin it fully. */
const LEAST_TWIST = 20;
const FULL_TWIST = 90;
const GRAVITY = 9.81;

/** Scales a value to 0 to 1 between two limits, keeping its sign. */
const ramp = (value: number, from: number, to: number) =>
  Math.sign(value) * Math.min(1, Math.max(0, (Math.abs(value) - from) / (to - from)));

export class SwingMeter {
  private samples: { at: number; pull: number; twist: number }[] = [];
  private last: number | null = null;

  /** `turn` is how fast the phone turns around its long side, in degrees a second. */
  add({ at, total, linear }: MotionSample, turn: number) {
    const dt = this.last === null ? 0 : Math.min(Math.max(at - this.last, 0), 50) / 1000;
    this.last = at;
    const size = (v: { x: number; y: number; z: number }) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    const pull = linear ? size(linear) : Math.abs(size(total) - GRAVITY);
    this.samples.push({ at, pull, twist: turn * dt });
    while (at - this.samples[0].at > SWING_MS) this.samples.shift();
  }

  /** The player picked the ball up: forget whatever the phone did before. */
  hold() {
    this.samples = [];
  }

  /** The player let go. Null if the phone hardly moved. */
  release(): Swing | null {
    const strongest = Math.max(0, ...this.samples.map((s) => s.pull));
    if (strongest < WEAKEST) return null;
    const twist = this.samples.reduce((sum, s) => (this.last! - s.at <= TWIST_MS ? sum + s.twist : sum), 0);
    return { speed: ramp(strongest, WEAKEST, STRONGEST), spin: ramp(twist, LEAST_TWIST, FULL_TWIST) };
  }
}

/** Pixels a millisecond: the slowest flick that throws, and a full-speed one. */
const SLOW_FLICK = 0.4;
const FAST_FLICK = 3;
/** The end of the flick sets the speed, and the whole stroke its line and curve. */
const FLICK_MS = 120;
const STROKE_MS = 600;
/** A stroke shorter than this, in pixels, is too short to read a curve from. */
const CURVE_PX = 40;
/** Radians the stroke turns from start to end: below the first is straight, the second is full spin. */
const LEAST_CURVE = 0.15;
const FULL_CURVE = 0.8;

type Point = { at: number; x: number; y: number };
export type Flick = Swing & { lean: number };

/** The direction from one point to another, 0 straight up the screen, positive to the right. */
const heading = (from: Point, to: Point) => Math.atan2(to.x - from.x, from.y - to.y);

/**
 * The other way to throw: flicking the ball up the screen. The ball heads the
 * way the stroke leans, and curving the stroke spins it, so a stroke that
 * bends right at the end hooks right.
 */
export class FlickMeter {
  private points: Point[] = [];

  add(at: number, x: number, y: number) {
    this.points.push({ at, x, y });
  }

  hold() {
    this.points = [];
  }

  /** `lean` is how far sideways the stroke went for each pixel up. */
  release(at: number): Flick | null {
    const recent = this.points.filter((p) => at - p.at <= FLICK_MS);
    if (recent.length < 2) return null;
    const time = Math.max(1, recent[recent.length - 1].at - recent[0].at);
    const up = (recent[0].y - recent[recent.length - 1].y) / time;
    if (up < SLOW_FLICK) return null;

    // The stroke starts where the finger was lowest, so a wind-up doesn't count.
    let stroke = this.points.filter((p) => at - p.at <= STROKE_MS);
    const lowest = stroke.reduce((low, p, i) => (p.y >= stroke[low].y ? i : low), 0);
    stroke = stroke.slice(lowest);
    const [first, last] = [stroke[0], stroke[stroke.length - 1]];
    const lean = (last.x - first.x) / Math.max(1, first.y - last.y);
    return { speed: ramp(up, SLOW_FLICK, FAST_FLICK), spin: curveOf(stroke), lean };
  }
}

/** How much a stroke turns between its first and last thirds, as spin from -1 to 1. */
function curveOf(stroke: Point[]) {
  const lengths = [0];
  for (let i = 1; i < stroke.length; i++) {
    const [a, b] = [stroke[i - 1], stroke[i]];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[lengths.length - 1];
  if (total < CURVE_PX) return 0;
  const last = stroke.length - 1;
  const at = (share: number) => lengths.findIndex((l) => l >= total * share);
  const start = heading(stroke[0], stroke[at(1 / 3)]);
  const end = heading(stroke[Math.min(at(2 / 3), last - 1)], stroke[last]);
  // Keep the turn between -pi and pi.
  const turn = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  return ramp(turn, LEAST_CURVE, FULL_CURVE);
}
