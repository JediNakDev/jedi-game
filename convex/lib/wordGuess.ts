// Word Guess rules, shared by the Convex backend (which enforces them) and the
// browser (which checks guesses for instant feedback). The answer list lives
// in ./words/answers.ts and only the server imports it.

import { ALLOWED } from "./words/allowed";

export const LENGTH = 5;
export const MAX_GUESSES = 6;

/** g: right place, y: in the word but elsewhere, r: not in the word (or no more copies of it). */
export type Mark = "g" | "y" | "r";

let allowed: Set<string> | null = null;
export function isAllowed(word: string) {
  if (!allowed) {
    allowed = new Set();
    for (let i = 0; i < ALLOWED.length; i += LENGTH) allowed.add(ALLOWED.slice(i, i + LENGTH));
  }
  return allowed.has(word);
}

/** Clues for a guess. Greens first, then yellows from the letters left over, so repeats are counted. */
export function markWord(answer: string, guess: string): string {
  const marks: Mark[] = Array(LENGTH).fill("r");
  const left = new Map<string, number>();
  for (let i = 0; i < LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = "g";
    else left.set(answer[i], (left.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < LENGTH; i++) {
    const n = left.get(guess[i]) ?? 0;
    if (marks[i] !== "g" && n > 0) {
      marks[i] = "y";
      left.set(guess[i], n - 1);
    }
  }
  return marks.join("");
}

const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th"];

/**
 * Hard mode: every green must stay put and every revealed letter must be used
 * again. Returns why the guess breaks that, or null if it's fine.
 */
export function hardModeProblem(previous: { word: string; marks: string }[], guess: string): string | null {
  for (const { word, marks } of previous) {
    for (let i = 0; i < LENGTH; i++) {
      if (marks[i] === "g" && guess[i] !== word[i]) return `${ORDINAL[i]} letter must be ${word[i].toUpperCase()}.`;
    }
    const needed = new Map<string, number>();
    for (let i = 0; i < LENGTH; i++) {
      if (marks[i] !== "r") needed.set(word[i], (needed.get(word[i]) ?? 0) + 1);
    }
    for (const [letter, count] of needed) {
      if ([...guess].filter((c) => c === letter).length < count) return `Guess must contain ${letter.toUpperCase()}.`;
    }
  }
  return null;
}

/** Why a guess can't be played yet, or null. */
export function guessProblem(word: string): string | null {
  if (word.length < LENGTH) return "Not enough letters.";
  if (!/^[a-z]{5}$/.test(word)) return "Letters only.";
  if (!isAllowed(word)) return "Not in the word list.";
  return null;
}

// --- Daily words ----------------------------------------------------------------

/** The first daily word: puzzle #1. */
export const FIRST_DAY = "2026-12-04";
const DAY_MS = 86_400_000;

export const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`));

/** Days since the first daily word; puzzle numbers are this plus one. */
export const dayIndex = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${FIRST_DAY}T00:00:00Z`)) / DAY_MS);

/** The player's own calendar date, which is what decides their daily word. */
export function localDay(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The grid of colored squares players share, without any letters. */
export function shareText(title: string, rows: string[], won: boolean, hard: boolean) {
  const squares: Record<string, string> = { g: "🟩", y: "🟨", r: "⬜" };
  const score = `${won ? rows.length : "X"}/${MAX_GUESSES}${hard ? "*" : ""}`;
  return [`${title} ${score}`, "", ...rows.map((marks) => [...marks].map((m) => squares[m]).join(""))].join("\n");
}
