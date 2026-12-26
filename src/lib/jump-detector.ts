// Turns a phone's motion sensors into jumps: it watches how fast the phone is
// moving up, so a quick lift or a real jump counts, and bringing it back down
// doesn't.

export type Vector = { x: number; y: number; z: number };

export type MotionSample = {
  /** Milliseconds. */
  at: number;
  /** What the accelerometer feels, gravity included. */
  total: Vector;
  /** The same without gravity, on phones that also have a gyroscope. */
  linear: Vector | null;
};

export type Sensitivity = "low" | "medium" | "high";

/** Upward speed, in meters a second, that counts as a jump. */
const JUMP_SPEED: Record<Sensitivity, number> = { low: 0.95, medium: 0.6, high: 0.35 };
/** No two jumps closer than this. */
const COOLDOWN_MS = 300;
/** Below this acceleration for this long, the phone is being held still. */
const STILL_ACCELERATION = 0.8;
const STILL_MS = 120;
/** Seconds for errors in the estimated speed, and in guessed gravity, to fade. */
const SPEED_FADE = 1;
const GRAVITY_FADE = 0.7;

const dot = (a: Vector, b: Vector) => a.x * b.x + a.y * b.y + a.z * b.z;
const mix = (a: Vector, b: Vector, f: (a: number, b: number) => number): Vector => ({
  x: f(a.x, b.x),
  y: f(a.y, b.y),
  z: f(a.z, b.z),
});

export class JumpDetector {
  private threshold: number;
  private gravity: Vector | null = null;
  private last: number | null = null;
  private stillSince: number | null = null;
  private lastJump = -Infinity;
  private armed = true;
  private speed = 0;

  constructor(sensitivity: Sensitivity) {
    this.threshold = JUMP_SPEED[sensitivity];
  }

  /** Takes the next sensor reading. Returns true on the one where a jump starts. */
  add({ at, total, linear }: MotionSample): boolean {
    const dt = this.last === null ? 0 : Math.min(Math.max(at - this.last, 0), 50) / 1000;
    this.last = at;

    // With a gyroscope the browser separates gravity for us. Without one,
    // gravity is whatever the accelerometer reads on average.
    const drift = 1 - Math.exp(-dt / GRAVITY_FADE);
    this.gravity = linear
      ? mix(total, linear, (t, l) => t - l)
      : this.gravity
        ? mix(this.gravity, total, (g, t) => g + (t - g) * drift)
        : total;
    const size = Math.sqrt(dot(this.gravity, this.gravity));
    if (size < 1) return false;
    const moving = linear ?? mix(total, this.gravity, (t, g) => t - g);

    // iPhones report every axis with the opposite sign to Android. Measuring
    // along the reported gravity cancels that out: up is positive on both.
    const up = dot(moving, this.gravity) / size;
    this.speed = (this.speed + up * dt) * Math.exp(-dt / SPEED_FADE);

    if (Math.sqrt(dot(moving, moving)) > STILL_ACCELERATION) this.stillSince = null;
    else this.stillSince ??= at;
    if (this.stillSince !== null && at - this.stillSince >= STILL_MS) this.speed = 0;

    if (this.speed < this.threshold * 0.3) this.armed = true;
    if (!this.armed || this.speed < this.threshold || at - this.lastJump < COOLDOWN_MS) return false;
    this.armed = false;
    this.lastJump = at;
    return true;
  }
}
