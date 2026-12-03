import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { recordResults } from "./history";
import { vWordMode } from "./schema";
import { ANSWERS } from "./lib/words/answers";
import {
  LENGTH,
  MAX_GUESSES,
  dayIndex,
  guessProblem,
  hardModeProblem,
  isDay,
  markWord,
} from "./lib/wordGuess";

const catalog = { slug: "word-guess", name: "Word Guess", historyTable: "wordGuessHistory" } as const;
type Mode = Infer<typeof vWordMode>;

async function requireUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Sign in to play.");
  return userId as Id<"users">;
}

// --- Picking words ----------------------------------------------------------------

/** A small seeded random number generator (mulberry32), seeded from a string. */
function seeded(text: string) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const answers = Array.from({ length: ANSWERS.length / LENGTH }, (_, i) => ANSWERS.slice(i * LENGTH, (i + 1) * LENGTH));
let dailyOrder: string[] | null = null;

/**
 * The daily word for a date. The answer list is public in the repo, so the
 * order comes from a shuffle seeded by the WORD_SEED environment variable,
 * which only the deployment knows. Every word comes up once before any repeats.
 */
function dailyAnswer(day: string) {
  if (!dailyOrder) {
    const random = seeded(process.env.WORD_SEED ?? "jedi-games");
    dailyOrder = [...answers];
    for (let i = dailyOrder.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [dailyOrder[i], dailyOrder[j]] = [dailyOrder[j], dailyOrder[i]];
    }
  }
  const n = dailyOrder.length;
  return dailyOrder[((dayIndex(day) % n) + n) % n];
}

/**
 * Daily words follow the player's own calendar, so a date may be a day either
 * side of today in UTC, but no further: nobody gets tomorrow's word early.
 */
function checkDay(day: string) {
  if (!isDay(day)) throw new ConvexError("That isn't a date.");
  const offset = (Date.parse(`${day}T00:00:00Z`) - Date.now()) / 86_400_000;
  if (offset < -2 || offset > 1) throw new ConvexError("That day's word isn't available.");
  if (dayIndex(day) < -1) throw new ConvexError("Daily words start on 4 December 2026.");
}

// --- Games ----------------------------------------------------------------------

/** The daily game for `day`, or the latest practice game. */
async function findGame(ctx: QueryCtx, userId: Id<"users">, mode: Mode, day: string | undefined) {
  return await ctx.db
    .query("wordGames")
    .withIndex("by_user_mode_day", (q) =>
      q.eq("userId", userId).eq("mode", mode).eq("day", mode === "daily" ? day : undefined),
    )
    .order("desc")
    .first();
}

async function prefersHard(ctx: QueryCtx, userId: Id<"users">) {
  const player = await ctx.db
    .query("wordPlayers")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  return player?.hard ?? false;
}

async function finish(ctx: MutationCtx, game: Doc<"wordGames">, guesses: Doc<"wordGames">["guesses"], won: boolean) {
  await ctx.db.patch(game._id, { guesses, phase: won ? "won" : "lost" });
  const detailId = await ctx.db.insert("wordGuessHistory", {
    gameId: game._id,
    userId: game.userId,
    mode: game.mode,
    day: game.day,
    answer: game.answer,
    guesses: guesses.map((g) => g.word),
    marks: guesses.map((g) => g.marks),
    won,
    hard: game.hard,
  });
  await recordResults(ctx, catalog, detailId, [game.userId], won ? game.userId : undefined);
}

const vArgs = { mode: vWordMode, day: v.string() };

/**
 * Plays a guess. The first guess of a daily word, or of a new practice word,
 * starts the game. `day` is the player's local date; practice ignores it.
 */
export const guess = mutation({
  args: { ...vArgs, word: v.string(), fresh: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { mode, day, word: raw, fresh }) => {
    const userId = await requireUser(ctx);
    const word = raw.trim().toLowerCase();
    const problem = guessProblem(word);
    if (problem) throw new ConvexError(problem);

    if (mode === "daily") checkDay(day);
    let game = await findGame(ctx, userId, mode, day);
    // A practice word starts when the last one is over and the player asks for a new one.
    if (mode === "practice" && game && game.phase !== "playing" && fresh) game = null;
    if (game && game.phase !== "playing") throw new ConvexError("This word is already done.");
    if (!game) {
      const id = await ctx.db.insert("wordGames", {
        userId,
        mode,
        day: mode === "daily" ? day : undefined,
        answer: mode === "daily" ? dailyAnswer(day) : answers[Math.floor(Math.random() * answers.length)],
        hard: await prefersHard(ctx, userId),
        guesses: [],
        phase: "playing",
      });
      game = (await ctx.db.get(id))!;
    }

    if (game.hard) {
      const broken = hardModeProblem(game.guesses, word);
      if (broken) throw new ConvexError(broken);
    }
    const marks = markWord(game.answer, word);
    const guesses = [...game.guesses, { word, marks }];
    if (marks === "g".repeat(LENGTH)) await finish(ctx, game, guesses, true);
    else if (guesses.length >= MAX_GUESSES) await finish(ctx, game, guesses, false);
    else await ctx.db.patch(game._id, { guesses });
    return null;
  },
});

/** The game as the player sees it: the answer only once it's over. */
export const get = query({
  args: vArgs,
  returns: v.union(
    v.null(),
    v.object({
      guesses: v.array(v.object({ word: v.string(), marks: v.string() })),
      phase: v.union(v.literal("playing"), v.literal("won"), v.literal("lost")),
      hard: v.boolean(),
      answer: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx, { mode, day }) => {
    const userId = await requireUser(ctx);
    const game = await findGame(ctx, userId, mode, day);
    if (!game) return null;
    return {
      guesses: game.guesses,
      phase: game.phase,
      hard: game.hard,
      answer: game.phase === "playing" ? null : game.answer,
    };
  },
});

// --- Hard mode ------------------------------------------------------------------

export const settings = query({
  args: {},
  returns: v.object({ hard: v.boolean() }),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    return { hard: userId ? await prefersHard(ctx, userId as Id<"users">) : false };
  },
});

/**
 * Turns hard mode on or off for future games and for the game on screen. As
 * usual for this kind of game, it can be turned off at any time but only
 * turned on before the first guess.
 */
export const setHard = mutation({
  args: { ...vArgs, hard: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { mode, day, hard }) => {
    const userId = await requireUser(ctx);
    const game = await findGame(ctx, userId, mode, day);
    const live = game?.phase === "playing" ? game : null;
    if (hard && live && live.guesses.length > 0) {
      throw new ConvexError("Hard mode can only be turned on before your first guess.");
    }
    const player = await ctx.db
      .query("wordPlayers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (player) await ctx.db.patch(player._id, { hard });
    else await ctx.db.insert("wordPlayers", { userId, hard });
    if (live) await ctx.db.patch(live._id, { hard });
    return null;
  },
});

// --- Statistics -----------------------------------------------------------------

/** Daily-word statistics: games, wins, streaks and how many guesses each win took. */
export const stats = query({
  args: { day: v.string() },
  returns: v.object({
    played: v.number(),
    won: v.number(),
    streak: v.number(),
    maxStreak: v.number(),
    distribution: v.array(v.number()),
    practicePlayed: v.number(),
    practiceWon: v.number(),
  }),
  handler: async (ctx, { day: today }) => {
    const userId = await requireUser(ctx);
    const rows = await ctx.db
      .query("wordGuessHistory")
      .withIndex("by_user_mode_day", (q) => q.eq("userId", userId))
      .collect();
    const daily = rows.filter((r) => r.mode === "daily" && r.day).sort((a, b) => a.day!.localeCompare(b.day!));
    const practice = rows.filter((r) => r.mode === "practice");

    const distribution: number[] = Array(MAX_GUESSES).fill(0);
    let run = 0;
    let maxStreak = 0;
    let lastIndex: number | null = null;
    for (const r of daily) {
      const index = dayIndex(r.day!);
      if (r.won) {
        distribution[r.guesses.length - 1]++;
        run = lastIndex !== null && index === lastIndex + 1 ? run + 1 : 1;
      } else run = 0;
      lastIndex = index;
      maxStreak = Math.max(maxStreak, run);
    }
    // A streak is still alive if the last daily win was today or yesterday.
    const alive = lastIndex !== null && isDay(today) && dayIndex(today) - lastIndex <= 1;

    return {
      played: daily.length,
      won: daily.filter((r) => r.won).length,
      streak: alive ? run : 0,
      maxStreak,
      distribution,
      practicePlayed: practice.length,
      practiceWon: practice.filter((r) => r.won).length,
    };
  },
});
