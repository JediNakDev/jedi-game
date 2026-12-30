// Bowling's rules and physics, shared by the server and the browser. The
// server decides what each throw knocks down, and the screen runs the same
// steps to show it. So everything here must give the same answer everywhere:
// only arithmetic and Math.sqrt, Math.abs, Math.min and Math.max.

export const FRAMES = 10;
const ALL_PINS = 10;
const FULL_RACK = 2 ** ALL_PINS - 1;

// --- The lane, in inches, seen from above ----------------------------------------
// x is 0 in the middle, y grows from the foul line to the pins. The lane is much
// shorter than a real one, with room to watch the ball travel before it hooks.

export const LANE = { halfWidth: 21, gutter: 9, headPin: 280, end: 324 };
export const BALL_RADIUS = 4.3;
const PIN_RADIUS = 2.4;
/** How far a falling pin reaches: it topples across its neighbors rather than sliding past. */
const FALLEN_REACH = 4.4;
/** The middle of each pin, front to back. */
export const PINS = [0, 1, 2, 3].flatMap((row) =>
  Array.from({ length: row + 1 }, (_, i) => ({ x: (i - row / 2) * 12, y: LANE.headPin + row * 10.4 })),
);
/** How far left or right a player can stand, and aim at the pins. */
export const MAX_STAND = 15;
export const MAX_AIM = 20;

const STEPS_PER_SECOND = 240;
export const STEP_MS = 1000 / STEPS_PER_SECOND;
const DT = 1 / STEPS_PER_SECOND;
const SLOWEST = 85;
const FASTEST = 200;
// Allow the slowest ball to cross the whole lane, then let the pins settle.
const MAX_STEPS = STEPS_PER_SECOND * (LANE.end / SLOWEST + 3);
/** Sideways push of full spin once the ball grips, near the pins. */
const HOOK = 42;
const HOOK_DISTANCE = 140;
/** A ball weighs about four pins. */
const BALL_MASS = 4.2;
const BOUNCE = 0.55;
const PIN_FRICTION = 90;

/** stand and aim are places across the lane, speed is 0 to 1, spin is -1 (left) to 1 (right). */
export type Throw = { stand: number; aim: number; speed: number; spin: number };

type Body = { x: number; y: number; vx: number; vy: number };
export type PinBody = Body & { index: number; down: boolean };
export type Roll = {
  steps: number;
  ball: Body & { spin: number; gutter: boolean };
  pins: PinBody[];
  over: boolean;
};

export const isStanding = (rack: number, pin: number) => Math.floor(rack / 2 ** pin) % 2 === 1;
export const countPins = (rack: number) => PINS.filter((_, i) => isStanding(rack, i)).length;

/** A ball about to leave the player's hand, with the pins in `rack` standing. */
export function newRoll({ stand, aim, speed, spin }: Throw, rack: number): Roll {
  const vy = SLOWEST + (FASTEST - SLOWEST) * speed;
  return {
    steps: 0,
    ball: { x: stand, y: 0, vx: ((aim - stand) * vy) / LANE.headPin, vy, spin, gutter: false },
    pins: PINS.flatMap((pin, index) => (isStanding(rack, index) ? [{ ...pin, vx: 0, vy: 0, index, down: false }] : [])),
    over: false,
  };
}

/** Bounces two circles off each other. Returns whether they touched. */
function collide(a: Body, b: Body, reach: number, massA: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const square = dx * dx + dy * dy;
  if (square >= reach * reach || square === 0) return false;
  const distance = Math.sqrt(square);
  const nx = dx / distance;
  const ny = dy / distance;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return false;
  const push = ((1 + BOUNCE) * closing) / (1 / massA + 1);
  a.vx -= (push / massA) * nx;
  a.vy -= (push / massA) * ny;
  b.vx += push * nx;
  b.vy += push * ny;
  return true;
}

/** Moves the ball and pins on one step. */
export function stepRoll(roll: Roll) {
  if (roll.over) return;
  const { ball, pins } = roll;
  roll.steps++;

  if (!ball.gutter) {
    const grip = Math.min(1, Math.max(0, (ball.y - (LANE.headPin - HOOK_DISTANCE)) / HOOK_DISTANCE));
    ball.vx += ball.spin * HOOK * grip * DT;
  }
  ball.x += ball.vx * DT;
  ball.y += ball.vy * DT;
  if (!ball.gutter && Math.abs(ball.x) > LANE.halfWidth && ball.y < LANE.end) {
    ball.gutter = true;
    ball.x = (ball.x < 0 ? -1 : 1) * (LANE.halfWidth + LANE.gutter / 2);
    ball.vx = 0;
  }

  let moving = ball.y < LANE.end;
  const wall = LANE.halfWidth + LANE.gutter - PIN_RADIUS;
  for (const pin of pins) {
    if (!pin.down) continue;
    pin.x += pin.vx * DT;
    pin.y += pin.vy * DT;
    // Pins bounce back off the side walls, sometimes into the ones still standing.
    if (Math.abs(pin.x) > wall && pin.x * pin.vx > 0) pin.vx *= -BOUNCE;
    const speed = Math.sqrt(pin.vx * pin.vx + pin.vy * pin.vy);
    const slower = speed === 0 ? 0 : Math.max(0, speed - PIN_FRICTION * DT) / speed;
    pin.vx *= slower;
    pin.vy *= slower;
    if (slower > 0 && pin.y < LANE.end + 10) moving = true;
  }

  for (let i = 0; i < pins.length; i++) {
    const a = pins[i];
    if (!ball.gutter && collide(ball, a, BALL_RADIUS + PIN_RADIUS, BALL_MASS)) a.down = true;
    for (let j = i + 1; j < pins.length; j++) {
      const b = pins[j];
      if (!a.down && !b.down) continue;
      const reach = a.down && b.down ? PIN_RADIUS * 2 : PIN_RADIUS + FALLEN_REACH;
      if (collide(a, b, reach, 1)) a.down = b.down = true;
    }
  }
  if (!moving || roll.steps >= MAX_STEPS) roll.over = true;
}

/** Plays a whole throw. Returns the pins left standing and how long it took. */
export function playThrow(ball: Throw, rack: number) {
  const roll = newRoll(ball, rack);
  while (!roll.over) stepRoll(roll);
  const left = roll.pins.reduce((sum, pin) => (pin.down ? sum : sum + 2 ** pin.index), 0);
  return { left, ms: roll.steps * STEP_MS };
}

// --- Scoring ------------------------------------------------------------------------

/** One frame on the score sheet. The total is null until its bonus balls are thrown. */
export type Frame = { marks: string[]; total: number | null };
export type Sheet = {
  frames: Frame[];
  /** Every pin so far, with the bonuses earned so far. */
  score: number;
  /** The frame being bowled, from 0, and the ball in it. Past the last frame once done. */
  frame: number;
  ball: number;
  /** Whether the next ball gets all ten pins. */
  fresh: boolean;
  done: boolean;
  strikes: number;
  spares: number;
};

/** Works out the whole score sheet from how many pins each ball knocked down. */
export function scoreSheet(downs: number[]): Sheet {
  const frames: Frame[] = [];
  const sheet: Sheet = { frames, score: 0, frame: 0, ball: 0, fresh: true, done: false, strikes: 0, spares: 0 };
  let at = 0;
  for (let frame = 0; frame < FRAMES; frame++) {
    const last = frame === FRAMES - 1;
    const first = downs[at];
    const second = downs[at + 1];
    const strike = first === ALL_PINS;
    const spare = !strike && second !== undefined && first + second === ALL_PINS;
    // A strike or spare counts the next balls too: three balls in all.
    const counted = downs.slice(at, at + (strike || spare ? 3 : 2));
    const complete = counted.length === (strike || spare ? 3 : 2);
    const thrown = last ? counted : downs.slice(at, at + (strike ? 1 : 2));

    const marks: string[] = [];
    let standing = ALL_PINS;
    for (const down of thrown) {
      const full = standing === ALL_PINS;
      standing -= down;
      if (standing > 0) {
        marks.push(down === 0 ? "-" : String(down));
        continue;
      }
      marks.push(full ? "X" : "/");
      if (full) sheet.strikes++;
      else sheet.spares++;
      standing = ALL_PINS;
    }
    sheet.score += counted.reduce((a, b) => a + b, 0);
    frames.push({ marks, total: complete ? sheet.score : null });

    const finished = last ? complete : strike || thrown.length === 2;
    if (!finished) {
      sheet.frame = frame;
      sheet.ball = thrown.length;
      sheet.fresh = standing === ALL_PINS;
      while (frames.length < FRAMES) frames.push({ marks: [], total: null });
      return sheet;
    }
    at += thrown.length;
  }
  return { ...sheet, frame: FRAMES, ball: 0, done: true };
}

/** A throw as stored, with the pins it left standing and how many it knocked down. */
export type Thrown = Throw & { left: number; down: number };

/** How long the result of a throw stays up before the next one. */
export const SHOW_MS = 1500;

/** How long the throw after `index` others takes to play, not counting SHOW_MS. */
export const throwMs = (throws: Thrown[], index: number) => playThrow(throws[index], rackBefore(throws, index)).ms;

/** The pins standing for ball number `index`. */
export function rackBefore(throws: Thrown[], index: number) {
  const { fresh, done } = scoreSheet(throws.slice(0, index).map((t) => t.down));
  return index === 0 || fresh || done ? FULL_RACK : throws[index - 1].left;
}
