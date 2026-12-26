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
const FLICK_MS = 120;

/** The other way to throw: flicking the ball up the screen. Leaning the flick spins it. */
export class FlickMeter {
  private points: { at: number; x: number; y: number }[] = [];

  add(at: number, x: number, y: number) {
    this.points.push({ at, x, y });
  }

  hold() {
    this.points = [];
  }

  release(at: number): Swing | null {
    const recent = this.points.filter((p) => at - p.at <= FLICK_MS);
    if (recent.length < 2) return null;
    const [first, last] = [recent[0], recent[recent.length - 1]];
    const time = Math.max(1, last.at - first.at);
    const up = (first.y - last.y) / time;
    if (up < SLOW_FLICK) return null;
    return { speed: ramp(up, SLOW_FLICK, FAST_FLICK), spin: ramp((last.x - first.x) / time / up, 0.15, 1) };
  }
}
