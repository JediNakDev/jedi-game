import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { checkGuess, checkSecret, markGuess } from "./lib/eqGuess";
import { isRoomCode, newRoomCode } from "./lib/rooms";
import { recordResults } from "./history";
import { displayName } from "./users";

const eqGuessCatalog = { slug: "eq-guess", name: "Equation Guess", historyTable: "eqGuessHistory" } as const;

/** Time to write a secret equation, and to make each guess. */
export const PHASE_MS = 5 * 60 * 1000;


async function requireUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Sign in to play.");
  return userId as Id<"users">;
}

async function gameByCode(ctx: QueryCtx, code: string) {
  const game = await ctx.db
    .query("eqGames")
    .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
    .unique();
  if (game === null) throw new ConvexError("No game with that code.");
  return game;
}

function opponentOf(game: Doc<"eqGames">, userId: Id<"users">) {
  return game.hostId === userId ? game.guestId : game.hostId;
}

const phaseToken = (g: Doc<"eqGames">) => `${g.phase}:${g.attempt}:${g.round}`;

/** Starts a timed phase and schedules what happens when its time runs out. */
async function startPhase(
  ctx: MutationCtx,
  game: Doc<"eqGames">,
  patch: Pick<Doc<"eqGames">, "phase" | "attempt" | "round">,
) {
  const phaseEndsAt = Date.now() + PHASE_MS;
  await ctx.db.patch(game._id, { ...patch, phaseEndsAt, readyIds: undefined });
  await ctx.scheduler.runAt(phaseEndsAt, internal.eqGuess.timeUp, {
    gameId: game._id,
    token: phaseToken({ ...game, ...patch }),
  });
}

async function finish(
  ctx: MutationCtx,
  game: Doc<"eqGames">,
  winnerId: Id<"users"> | undefined,
  endReason: NonNullable<Doc<"eqGames">["endReason"]>,
) {
  await ctx.db.patch(game._id, { phase: "finished", phaseEndsAt: undefined, winnerId, endReason });

  const guestId = game.guestId!;
  const secrets = await ctx.db
    .query("eqSecrets")
    .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
    .collect();
  const secretOf = (id: Id<"users">) => secrets.find((s) => s.userId === id)?.equation;
  const detailId = await ctx.db.insert("eqGuessHistory", {
    matchId: game._id,
    hostId: game.hostId,
    guestId,
    winnerId,
    endReason,
    hostSecret: secretOf(game.hostId),
    guestSecret: secretOf(guestId),
    attempts: game.attempt - (game.matchAttempt ?? 0) + 1,
    rounds: game.round,
    strictGuesses: game.strictGuesses ?? false,
  });
  await recordResults(ctx, eqGuessCatalog, detailId, [game.hostId, guestId], winnerId);
}

/** Marks this round's guesses and decides whether the match is over. */
async function resolveRound(ctx: MutationCtx, game: Doc<"eqGames">) {
  const secrets = await ctx.db
    .query("eqSecrets")
    .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
    .collect();
  const guesses = await ctx.db
    .query("eqGuesses")
    .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
    .filter((q) => q.eq(q.field("round"), game.round))
    .collect();

  const solvers: Id<"users">[] = [];
  for (const g of guesses) {
    const target = secrets.find((s) => s.userId !== g.userId)!;
    const marks = markGuess(target.equation, g.guess).join("");
    await ctx.db.patch(g._id, { marks });
    if (marks === "ggggggggg") solvers.push(g.userId);
  }

  if (solvers.length === 1) return finish(ctx, game, solvers[0], "solved");
  if (solvers.length === 2) {
    // Both cracked it in the same round: show both equations, then play again
    // once both players are ready.
    return startPhase(ctx, game, { phase: "tied", attempt: game.attempt, round: game.round });
  }
  return startPhase(ctx, game, { phase: "guessing", attempt: game.attempt, round: game.round + 1 });
}

/**
 * Makes a room. The browser can suggest the code so it can open the room
 * while this runs; if that code is bad or taken, a fresh one is used and
 * returned instead.
 */
export const create = mutation({
  args: { code: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, args) => {
    const hostId = await requireUser(ctx);
    const taken = async (c: string) =>
      (await ctx.db
        .query("eqGames")
        .withIndex("by_code", (q) => q.eq("code", c))
        .first()) !== null;
    let code = args.code ?? newRoomCode();
    while (!isRoomCode(code) || (await taken(code))) code = newRoomCode();
    await ctx.db.insert("eqGames", { code, hostId, phase: "waiting", attempt: 0, round: 0 });
    return code;
  },
});

export const join = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.hostId === userId || game.guestId === userId) return null;
    if (game.phase !== "waiting" || game.guestId !== undefined) {
      throw new ConvexError("This room already has two players.");
    }
    await ctx.db.patch(game._id, { guestId: userId });
    return null;
  },
});

/** The room's creator changes the room's settings before the game starts. */
export const updateSettings = mutation({
  args: { code: v.string(), strictGuesses: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { code, strictGuesses }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.hostId !== userId) throw new ConvexError("Only the player who made the room can change settings.");
    if (game.phase !== "waiting") throw new ConvexError("Settings are locked once the game starts.");
    await ctx.db.patch(game._id, { strictGuesses });
    return null;
  },
});

/** The room's creator starts the match once an opponent has joined. */
export const start = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.hostId !== userId) throw new ConvexError("Only the player who made the room can start it.");
    if (game.phase !== "waiting") throw new ConvexError("This game has already started.");
    if (game.guestId === undefined) throw new ConvexError("Wait for an opponent to join first.");
    await startPhase(ctx, game, { phase: "setup", attempt: 0, round: 0 });
    return null;
  },
});

export const submitSecret = mutation({
  args: { code: v.string(), equation: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, equation }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.phase !== "setup" || opponentOf(game, userId) === undefined) {
      throw new ConvexError("You can't set an equation right now.");
    }
    const check = checkSecret(equation);
    if (!check.ok) throw new ConvexError(check.reason);

    const secrets = await ctx.db
      .query("eqSecrets")
      .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
      .collect();
    if (secrets.some((s) => s.userId === userId)) throw new ConvexError("Your equation is already locked in.");
    await ctx.db.insert("eqSecrets", { gameId: game._id, userId, attempt: game.attempt, equation });

    if (secrets.length === 1) {
      await startPhase(ctx, game, { phase: "guessing", attempt: game.attempt, round: 1 });
    }
    return null;
  },
});

export const submitGuess = mutation({
  args: { code: v.string(), guess: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, guess }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.phase !== "guessing" || opponentOf(game, userId) === undefined) {
      throw new ConvexError("You can't guess right now.");
    }
    const check = game.strictGuesses ? checkSecret(guess) : checkGuess(guess);
    if (!check.ok) throw new ConvexError(check.reason);

    const thisRound = await ctx.db
      .query("eqGuesses")
      .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
      .filter((q) => q.eq(q.field("round"), game.round))
      .collect();
    if (thisRound.some((g) => g.userId === userId)) {
      throw new ConvexError("You already guessed this round.");
    }
    await ctx.db.insert("eqGuesses", {
      gameId: game._id,
      userId,
      attempt: game.attempt,
      round: game.round,
      guess,
    });
    if (thisRound.length === 1) await resolveRound(ctx, game);
    return null;
  },
});

/**
 * Both players press Ready: after a tie, to write new equations, and after a
 * match, to play another one in the same room.
 */
export const ready = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if ((game.phase !== "tied" && game.phase !== "finished") || opponentOf(game, userId) === undefined) {
      throw new ConvexError("There's nothing to get ready for right now.");
    }
    const readyIds = game.readyIds ?? [];
    if (readyIds.includes(userId)) return null;
    if (readyIds.length === 0) {
      await ctx.db.patch(game._id, { readyIds: [userId] });
      return null;
    }
    const attempt = game.attempt + 1;
    if (game.phase === "finished") {
      // A new match in the same room.
      await ctx.db.patch(game._id, { matchAttempt: attempt, winnerId: undefined, endReason: undefined });
    }
    await startPhase(ctx, game, { phase: "setup", attempt, round: 0 });
    return null;
  },
});

/** Runs when a phase's clock hits zero. Ignored if the phase already moved on. */
export const timeUp = internalMutation({
  args: { gameId: v.id("eqGames"), token: v.string() },
  returns: v.null(),
  handler: async (ctx, { gameId, token }) => {
    const game = await ctx.db.get(gameId);
    if (game === null || phaseToken(game) !== token) return null;

    if (game.phase === "guessing") {
      await resolveRound(ctx, game);
    } else if (game.phase === "tied") {
      // Nobody has to wait forever for Ready: the next equations start anyway.
      await startPhase(ctx, game, { phase: "setup", attempt: game.attempt + 1, round: 0 });
    } else if (game.phase === "setup") {
      // Whoever locked in an equation wins; if nobody did, nobody wins.
      const secret = await ctx.db
        .query("eqSecrets")
        .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
        .first();
      await finish(ctx, game, secret?.userId, secret ? "forfeit" : "noShow");
    }
    return null;
  },
});

const vPlayer = v.object({ name: v.string(), isYou: v.boolean() });
const vGuessRow = v.object({
  round: v.number(),
  guess: v.string(),
  marks: v.union(v.string(), v.null()),
});

/** The match as the caller is allowed to see it: never the opponent's secret mid-game. */
export const get = query({
  args: { code: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      phase: v.string(),
      phaseEndsAt: v.union(v.number(), v.null()),
      attempt: v.number(),
      round: v.number(),
      role: v.union(v.literal("player"), v.literal("visitor")),
      isHost: v.boolean(),
      strictGuesses: v.boolean(),
      host: vPlayer,
      guest: v.union(vPlayer, v.null()),
      yourSecret: v.union(v.string(), v.null()),
      opponentSecret: v.union(v.string(), v.null()),
      opponentLockedIn: v.boolean(),
      youReady: v.boolean(),
      // True when these equations replace ones that were both cracked in the same round.
      tieReplay: v.boolean(),
      // Matches finished in this room so far, from the caller's side.
      score: v.object({ you: v.number(), opponent: v.number(), draws: v.number() }),
      opponentReady: v.boolean(),
      yourGuesses: v.array(vGuessRow),
      opponentGuesses: v.array(vGuessRow),
      youGuessedThisRound: v.boolean(),
      opponentGuessedThisRound: v.boolean(),
      result: v.union(
        v.null(),
        v.object({
          outcome: v.union(v.literal("won"), v.literal("lost"), v.literal("draw")),
          reason: v.string(),
        }),
      ),
    }),
  ),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await ctx.db
      .query("eqGames")
      .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
      .unique();
    if (game === null) return null;

    const isPlayer = game.hostId === userId || game.guestId === userId;
    const opponentId = isPlayer ? opponentOf(game, userId) : undefined;
    const name = (id: Id<"users">) => displayName(ctx, id);
    const player = async (id: Id<"users">) => ({ name: await name(id), isYou: id === userId });

    const [secrets, guesses, played] = await Promise.all([
      ctx.db
        .query("eqSecrets")
        .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
        .collect(),
      ctx.db
        .query("eqGuesses")
        .withIndex("by_game_attempt", (q) => q.eq("gameId", game._id).eq("attempt", game.attempt))
        .collect(),
      ctx.db
        .query("eqGuessHistory")
        .withIndex("by_match", (q) => q.eq("matchId", game._id))
        .collect(),
    ]);
    const score = {
      you: played.filter((m) => m.winnerId !== undefined && m.winnerId === (isPlayer ? userId : game.hostId)).length,
      opponent: played.filter((m) => m.winnerId !== undefined && m.winnerId === (isPlayer ? opponentId : game.guestId)).length,
      draws: played.filter((m) => m.winnerId === undefined).length,
    };
    const finished = game.phase === "finished";
    // Secrets are shown at the end, and after a tie before new ones are written.
    const revealed = finished || game.phase === "tied";
    const rows = (who: Id<"users"> | undefined) =>
      guesses
        .filter((g) => g.userId === who && (who === userId || g.marks !== undefined))
        .map((g) => ({ round: g.round, guess: g.guess, marks: g.marks ?? null }));
    const guessedNow = (who: Id<"users"> | undefined) =>
      game.phase === "guessing" && guesses.some((g) => g.userId === who && g.round === game.round);

    let result = null;
    if (finished && isPlayer) {
      const opponentName = opponentId ? await name(opponentId) : "Your opponent";
      if (game.winnerId === undefined) {
        result = { outcome: "draw" as const, reason: "Neither player locked in an equation in time." };
      } else if (game.winnerId === userId) {
        result = {
          outcome: "won" as const,
          reason:
            game.endReason === "forfeit"
              ? `${opponentName} didn't lock in an equation in time.`
              : `You cracked ${opponentName}'s equation first.`,
        };
      } else {
        result = {
          outcome: "lost" as const,
          reason:
            game.endReason === "forfeit"
              ? "You didn't lock in an equation in time."
              : `${opponentName} cracked your equation first.`,
        };
      }
    }

    return {
      code: game.code,
      phase: game.phase,
      phaseEndsAt: game.phaseEndsAt ?? null,
      attempt: game.attempt,
      round: game.round,
      role: isPlayer ? ("player" as const) : ("visitor" as const),
      isHost: game.hostId === userId,
      strictGuesses: game.strictGuesses ?? false,
      host: await player(game.hostId),
      guest: game.guestId ? await player(game.guestId) : null,
      yourSecret: secrets.find((s) => s.userId === userId)?.equation ?? null,
      opponentSecret: revealed && isPlayer ? (secrets.find((s) => s.userId === opponentId)?.equation ?? null) : null,
      opponentLockedIn: secrets.some((s) => s.userId === opponentId),
      tieReplay: game.attempt > (game.matchAttempt ?? 0),
      score,
      youReady: (game.readyIds ?? []).includes(userId),
      opponentReady: opponentId !== undefined && (game.readyIds ?? []).includes(opponentId),
      yourGuesses: isPlayer ? rows(userId) : [],
      opponentGuesses: isPlayer ? rows(opponentId) : [],
      youGuessedThisRound: guessedNow(userId),
      opponentGuessedThisRound: guessedNow(opponentId),
      result,
    };
  },
});
