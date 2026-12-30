import { describe, expect, test } from "vitest";
import { LANE, STEP_MS, newRoll, playThrow, stepRoll, type Throw } from "../convex/lib/bowling";
import { FlickMeter } from "../src/lib/swing";

const FULL_RACK = 1023;
const straight: Throw = { stand: 0, aim: 0, speed: 1, spin: 0 };

test("even the fastest throw travels for over a second before hitting the pins", () => {
  const roll = newRoll(straight, FULL_RACK);
  for (let tick = 0; tick < 1000 / STEP_MS; tick++) stepRoll(roll);
  expect(roll.over).toBe(false);
  expect(roll.ball.y).toBeLessThan(LANE.headPin);
  expect(roll.pins.every((pin) => !pin.down)).toBe(true);
});

test("wrist spin waits until the ball approaches the pins", () => {
  const roll = newRoll({ ...straight, spin: 1 }, FULL_RACK);
  for (let tick = 0; tick < 500 / STEP_MS; tick++) stepRoll(roll);
  expect(roll.ball.x).toBe(0);
  expect(roll.ball.vx).toBe(0);
  while (roll.ball.y < LANE.headPin - 20) stepRoll(roll);
  expect(roll.ball.x).toBeGreaterThan(0);
  expect(roll.ball.vx).toBeGreaterThan(0);
});

test.each([0, 0.5, 1])("throws finish naturally on the longer lane at speed %s", (speed) => {
  for (const stand of [-15, 0, 15]) {
    for (const aim of [-20, 0, 20]) {
      for (const spin of [-1, 0, 1]) {
        const replay = newRoll({ stand, aim, speed, spin }, FULL_RACK);
        while (!replay.over) stepRoll(replay);
        // Finish because the ball and pins settled, rather than the safety limit.
        expect(replay.ball.y).toBeGreaterThanOrEqual(LANE.end);
        expect(replay.steps * STEP_MS).toBeLessThan(6000);
      }
    }
  }
});

test("a slow straight throw reaches the rack and knocks down pins", () => {
  const result = playThrow({ ...straight, speed: 0 }, FULL_RACK);
  expect(result.left).not.toBe(FULL_RACK);
  expect(result.ms).toBeGreaterThan(3000);
});

describe("flicking the ball", () => {
  /** A stroke up the screen, `bend` pixels sideways at each step squared, so it curves. */
  function flick(lean: number, bend: number) {
    const meter = new FlickMeter();
    let x = 200;
    for (let i = 0; i <= 10; i++) {
      x += lean * 30 + bend * i;
      meter.add(i * 10, x, 600 - i * 30);
    }
    return meter.release(100)!;
  }

  test("a straight flick up rolls straight", () => {
    expect(flick(0, 0)).toMatchObject({ spin: 0, lean: 0 });
  });

  test("a straight flick that leans doesn't spin", () => {
    const thrown = flick(0.3, 0);
    expect(thrown.spin).toBe(0);
    expect(thrown.lean).toBeCloseTo(0.3);
  });

  test("bending right at the end hooks right, and left hooks left", () => {
    expect(flick(0, 3).spin).toBeGreaterThan(0.3);
    expect(flick(0, -3).spin).toBeLessThan(-0.3);
  });

  test("a wind-up down the screen before the flick doesn't count", () => {
    const meter = new FlickMeter();
    meter.add(0, 100, 400);
    meter.add(50, 300, 600);
    for (let i = 1; i <= 10; i++) meter.add(50 + i * 10, 300, 600 - i * 30);
    expect(meter.release(150)).toMatchObject({ spin: 0, lean: 0 });
  });
});
