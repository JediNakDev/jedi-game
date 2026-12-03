// Rules of eq-guess, shared by the Convex backend and the browser.
//
// An equation is exactly 9 cells, one character per cell, drawn from the
// digits 0-9 and the symbols + - * / ^ =. A secret equation must:
// - contain exactly one "=",
// - start and end with a digit and never put two symbols next to each other,
// - not write a multi-digit number with a leading zero,
// - be true, evaluating "^" first (right to left), then * and / (left to
//   right), then + and - (left to right), with exact fractions.
// A guess only needs the right length and characters.

export const CELLS = 9;
export const DIGITS = "0123456789";
export const SYMBOLS = "+-*/^=";
export const ALLOWED = DIGITS + SYMBOLS;

/** Room codes skip look-alikes (0/O, 1/I). */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random room code, like "K7QXM". The browser picks one up front to open the room right away. */
export function newRoomCode() {
  return Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
}

export const isRoomCode = (code: string) => code.length === 5 && [...code].every((c) => CODE_ALPHABET.includes(c));

/** How each stored character is shown on screen. */
export const DISPLAY: Record<string, string> = { "-": "−", "*": "×", "/": "÷" };

export const displayChar = (c: string) => DISPLAY[c] ?? c;

/** Per-cell feedback: green (right place), yellow (elsewhere), red (absent). */
export type Mark = "g" | "y" | "r";

export type Check = { ok: true } | { ok: false; reason: string };

const isDigit = (c: string) => c >= "0" && c <= "9";

export function checkGuess(guess: string): Check {
  if (guess.length !== CELLS) return { ok: false, reason: `Fill all ${CELLS} cells.` };
  for (const c of guess) {
    if (!ALLOWED.includes(c)) return { ok: false, reason: `"${c}" isn't a digit or an allowed symbol.` };
  }
  return { ok: true };
}

export function checkSecret(eq: string): Check {
  const basic = checkGuess(eq);
  if (!basic.ok) return basic;

  const equals = [...eq].filter((c) => c === "=").length;
  if (equals !== 1) return { ok: false, reason: "Use exactly one = sign." };
  if (!isDigit(eq[0]) || !isDigit(eq[CELLS - 1])) {
    return { ok: false, reason: "Start and end with a number." };
  }
  for (let i = 1; i < CELLS; i++) {
    if (!isDigit(eq[i]) && !isDigit(eq[i - 1])) {
      return { ok: false, reason: "Two symbols can't sit next to each other." };
    }
  }
  for (const number of eq.split(/[^0-9]/)) {
    if (number.length > 1 && number[0] === "0") {
      return { ok: false, reason: `${number} has a leading zero.` };
    }
  }

  const [left, right] = eq.split("=");
  let l: Fraction, r: Fraction;
  try {
    l = evaluate(left);
    r = evaluate(right);
  } catch (e) {
    return { ok: false, reason: e instanceof MathError ? e.message : "That equation can't be worked out." };
  }
  if (l.n !== r.n || l.d !== r.d) {
    return { ok: false, reason: `Not true: the left side is ${show(l)}, the right side is ${show(r)}.` };
  }
  return { ok: true };
}

/** Marks a guess against the secret, like the show's traffic lights. */
export function markGuess(secret: string, guess: string): Mark[] {
  const marks: Mark[] = Array(CELLS).fill("r");
  const unmatched = new Map<string, number>();
  for (let i = 0; i < CELLS; i++) {
    if (guess[i] === secret[i]) marks[i] = "g";
    else unmatched.set(secret[i], (unmatched.get(secret[i]) ?? 0) + 1);
  }
  for (let i = 0; i < CELLS; i++) {
    const left = unmatched.get(guess[i]) ?? 0;
    if (marks[i] !== "g" && left > 0) {
      marks[i] = "y";
      unmatched.set(guess[i], left - 1);
    }
  }
  return marks;
}

// --- Exact arithmetic -------------------------------------------------------

type Fraction = { n: bigint; d: bigint };

class MathError extends Error {}

/** Exponents past this would need more digits than an equation can hold. */
const MAX_EXPONENT = 4096n;

const abs = (x: bigint) => (x < 0n ? -x : x);

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

function frac(n: bigint, d: bigint): Fraction {
  if (d === 0n) throw new MathError("Dividing by zero isn't allowed.");
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}

function show({ n, d }: Fraction) {
  return d === 1n ? `${n}` : `${n}/${d}`;
}

function power(base: Fraction, exp: Fraction): Fraction {
  if (exp.d !== 1n) throw new MathError("Exponents must work out to whole numbers.");
  const e = exp.n;
  if (e === 0n && base.n === 0n) throw new MathError("0^0 isn't defined.");
  if (e < 0n) return power(frac(base.d, base.n), { n: -e, d: 1n });
  if (abs(base.n) <= 1n && base.d === 1n) return frac(e % 2n === 0n ? abs(base.n) : base.n, 1n);
  if (base.n === 0n) return frac(0n, 1n);
  if (e > MAX_EXPONENT) throw new MathError("That power is too big to fit in an equation.");
  return frac(base.n ** e, base.d ** e);
}

/** Evaluates one side of an equation (digits and + - * / ^ only). */
function evaluate(expr: string): Fraction {
  const tokens = expr.match(/\d+|[-+*/^]/g) ?? [];
  let pos = 0;

  const number = (): Fraction => frac(BigInt(tokens[pos++]), 1n);
  // "^" binds tightest and groups right to left: 2^3^2 is 2^9.
  const powers = (): Fraction => {
    const base = number();
    if (tokens[pos] !== "^") return base;
    pos++;
    return power(base, powers());
  };
  const products = (): Fraction => {
    let acc = powers();
    while (tokens[pos] === "*" || tokens[pos] === "/") {
      const op = tokens[pos++];
      const x = powers();
      acc = op === "*" ? frac(acc.n * x.n, acc.d * x.d) : frac(acc.n * x.d, acc.d * x.n);
    }
    return acc;
  };
  let acc = products();
  while (tokens[pos] === "+" || tokens[pos] === "-") {
    const sign = tokens[pos++] === "+" ? 1n : -1n;
    const x = products();
    acc = frac(acc.n * x.d + sign * x.n * acc.d, acc.d * x.d);
  }
  return acc;
}
