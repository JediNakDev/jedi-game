import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import {
  CLASSIC_START,
  canMate,
  makeMove,
  outcome,
  parseFen,
  parseUci,
  randomFischerStart,
  repetitionKey,
  san,
  toFen,
  uci,
  type Color,
} from "./lib/chess";
import { isRoomCode, newRoomCode } from "./lib/rooms";
import { recordResults } from "./history";
import { vChessEnd, vChessVariant } from "./schema";
import { displayName } from "./users";

const catalog = { slug: "chess", name: "Chess", historyTable: "chessHistory" } as const;

export const DEFAULT_INITIAL_MS = 10 * 60_000;
export const DEFAULT_INCREMENT_MS = 0;
const MAX_INITIAL_MS = 180 * 60_000;
const MAX_INCREMENT_MS = 60_000;

type Game = Doc<"chessGames">;
type EndReason = Infer<typeof vChessEnd>;

async function requireUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Sign in to play.");
  return userId as Id<"users">;
}

async function gameByCode(ctx: QueryCtx, code: string) {
  const game = await ctx.db
    .query("chessGames")
    .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
    .unique();
  if (game === null) throw new ConvexError("No game with that code.");
  return game;
}

const blackIdOf = (g: Game) => (g.whiteId === g.hostId ? g.guestId! : g.hostId);
const idOf = (g: Game, color: Color) => (color === "w" ? g.whiteId! : blackIdOf(g));
const colorOf = (g: Game, userId: Id<"users">): Color | null =>
  g.whiteId === userId ? "w" : g.whiteId && blackIdOf(g) === userId ? "b" : null;

function checkClock(initialMs: number, incrementMs: number) {
  if (!Number.isInteger(initialMs) || initialMs < 60_000 || initialMs > MAX_INITIAL_MS) {
    throw new ConvexError("Starting time must be between 1 and 180 minutes.");
  }
  if (!Number.isInteger(incrementMs) || incrementMs < 0 || incrementMs > MAX_INCREMENT_MS) {
    throw new ConvexError("Increment must be between 0 and 60 seconds.");
  }
}

/** Schedules the loss on time for whoever is to move, unless they move first. */
async function scheduleFlag(ctx: MutationCtx, gameId: Id<"chessGames">, ply: number, at: number) {
  await ctx.scheduler.runAt(at, internal.chess.flag, { gameId, ply });
}

async function finish(ctx: MutationCtx, game: Game, winner: Color | null, endReason: EndReason, patch: Partial<Game> = {}) {
  const winnerId = winner ? idOf(game, winner) : undefined;
  const final = { ...game, ...patch };
  await ctx.db.patch(game._id, {
    ...patch,
    phase: "finished",
    winnerId,
    endReason,
    drawOfferBy: undefined,
  });
  const detailId = await ctx.db.insert("chessHistory", {
    matchId: game._id,
    variant: game.variant,
    whiteId: game.whiteId!,
    blackId: blackIdOf(game),
    winnerId,
    endReason,
    startFen: game.startFen!,
    finalFen: final.fen!,
    sans: final.moves.map((m) => m.san),
    initialMs: game.initialMs,
    incrementMs: game.incrementMs,
  });
  await recordResults(ctx, catalog, detailId, [game.whiteId!, blackIdOf(game)], winnerId);
}

// --- Rooms ----------------------------------------------------------------------

/** Makes a room. Like eq-guess, the browser may suggest the code so it can open the room right away. */
export const create = mutation({
  args: {
    code: v.optional(v.string()),
    variant: vChessVariant,
    initialMs: v.optional(v.number()),
    incrementMs: v.optional(v.number()),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const hostId = await requireUser(ctx);
    const initialMs = args.initialMs ?? DEFAULT_INITIAL_MS;
    const incrementMs = args.incrementMs ?? DEFAULT_INCREMENT_MS;
    checkClock(initialMs, incrementMs);
    const taken = async (c: string) =>
      (await ctx.db
        .query("chessGames")
        .withIndex("by_code", (q) => q.eq("code", c))
        .first()) !== null;
    let code = args.code ?? newRoomCode();
    while (!isRoomCode(code) || (await taken(code))) code = newRoomCode();
    await ctx.db.insert("chessGames", {
      code,
      variant: args.variant,
      hostId,
      phase: "waiting",
      initialMs,
      incrementMs,
      moves: [],
      keys: [],
      whiteMs: initialMs,
      blackMs: initialMs,
    });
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

export const updateSettings = mutation({
  args: { code: v.string(), initialMs: v.number(), incrementMs: v.number() },
  returns: v.null(),
  handler: async (ctx, { code, initialMs, incrementMs }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.hostId !== userId) throw new ConvexError("Only the player who made the room can change settings.");
    if (game.phase !== "waiting") throw new ConvexError("Settings are locked once the game starts.");
    checkClock(initialMs, incrementMs);
    await ctx.db.patch(game._id, { initialMs, incrementMs, whiteMs: initialMs, blackMs: initialMs });
    return null;
  },
});

export const start = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.hostId !== userId) throw new ConvexError("Only the player who made the room can start it.");
    if (game.phase !== "waiting") throw new ConvexError("This game has already started.");
    if (game.guestId === undefined) throw new ConvexError("Wait for an opponent to join first.");

    const startFen = game.variant === "classic" ? CLASSIC_START : randomFischerStart();
    const pos = parseFen(startFen);
    const now = Date.now();
    await ctx.db.patch(game._id, {
      phase: "playing",
      whiteId: Math.random() < 0.5 ? game.hostId : game.guestId,
      startFen,
      fen: startFen,
      moves: [],
      keys: [repetitionKey(pos)],
      whiteMs: game.initialMs,
      blackMs: game.initialMs,
      turnStartedAt: now,
    });
    await scheduleFlag(ctx, game._id, 0, now + game.initialMs);
    return null;
  },
});

// --- Playing --------------------------------------------------------------------

/** Makes a move, given in UCI like "e2e4" or "e7e8q". Castling may name the king's target or the rook. */
export const move = mutation({
  args: { code: v.string(), uci: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, args.code);
    const color = colorOf(game, userId);
    if (game.phase !== "playing" || color === null) throw new ConvexError("You can't move right now.");
    const pos = parseFen(game.fen!);
    if (pos.turn !== color) throw new ConvexError("It's not your turn.");

    const now = Date.now();
    const clock = color === "w" ? "whiteMs" : "blackMs";
    const left = game[clock] - (now - game.turnStartedAt!);
    if (left <= 0) {
      await loseOnTime(ctx, game, color);
      return null;
    }

    const found = parseUci(pos, args.uci);
    if (!found) throw new ConvexError("That move isn't legal.");
    const next = makeMove(pos, found);
    const keys = [...game.keys, repetitionKey(next)];
    const patch: Partial<Game> = {
      fen: toFen(next),
      moves: [...game.moves, { uci: uci(found), san: san(pos, found), from: found.from, to: found.to }],
      keys,
      [clock]: left + game.incrementMs,
      turnStartedAt: now,
      drawOfferBy: undefined,
    };

    const result = outcome(next, keys);
    if (result.over) {
      await finish(ctx, game, result.winner, result.reason, patch);
      return null;
    }
    await ctx.db.patch(game._id, patch);
    const otherLeft = color === "w" ? game.blackMs : game.whiteMs;
    await scheduleFlag(ctx, game._id, patch.moves!.length, now + otherLeft);
    return null;
  },
});

async function loseOnTime(ctx: MutationCtx, game: Game, color: Color) {
  const clock = color === "w" ? "whiteMs" : "blackMs";
  const other: Color = color === "w" ? "b" : "w";
  // You can't lose on time to someone who couldn't checkmate you.
  const winner = canMate(parseFen(game.fen!).board, other) ? other : null;
  await finish(ctx, game, winner, "timeout", { [clock]: 0 });
}

export const flag = internalMutation({
  args: { gameId: v.id("chessGames"), ply: v.number() },
  returns: v.null(),
  handler: async (ctx, { gameId, ply }) => {
    const game = await ctx.db.get(gameId);
    if (!game || game.phase !== "playing" || game.moves.length !== ply) return null;
    const color = parseFen(game.fen!).turn;
    const left = game[color === "w" ? "whiteMs" : "blackMs"] - (Date.now() - game.turnStartedAt!);
    if (left > 0) {
      await scheduleFlag(ctx, gameId, ply, Date.now() + left);
      return null;
    }
    await loseOnTime(ctx, game, color);
    return null;
  },
});

export const resign = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    const color = colorOf(game, userId);
    if (game.phase !== "playing" || color === null) throw new ConvexError("You can't resign right now.");
    await finish(ctx, game, color === "w" ? "b" : "w", "resign");
    return null;
  },
});

export const offerDraw = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.phase !== "playing" || colorOf(game, userId) === null) throw new ConvexError("You can't offer a draw now.");
    // If they already offered one, offering back accepts it.
    if (game.drawOfferBy && game.drawOfferBy !== userId) {
      await finish(ctx, game, null, "agreement");
      return null;
    }
    await ctx.db.patch(game._id, { drawOfferBy: userId });
    return null;
  },
});

export const answerDraw = mutation({
  args: { code: v.string(), accept: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { code, accept }) => {
    const userId = await requireUser(ctx);
    const game = await gameByCode(ctx, code);
    if (game.phase !== "playing" || colorOf(game, userId) === null || !game.drawOfferBy || game.drawOfferBy === userId) {
      throw new ConvexError("There's no draw offer to answer.");
    }
    if (accept) await finish(ctx, game, null, "agreement");
    else await ctx.db.patch(game._id, { drawOfferBy: undefined });
    return null;
  },
});

// --- Reading --------------------------------------------------------------------

const vPlayer = v.object({ name: v.string(), isYou: v.boolean() });
const vColor = v.union(v.literal("w"), v.literal("b"));

/** The room as the caller sees it. Chess has no secrets, so visitors can watch. */
export const get = query({
  args: { code: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      variant: vChessVariant,
      phase: v.union(v.literal("waiting"), v.literal("playing"), v.literal("finished")),
      role: v.union(v.literal("player"), v.literal("visitor")),
      isHost: v.boolean(),
      host: vPlayer,
      guest: v.union(vPlayer, v.null()),
      initialMs: v.number(),
      incrementMs: v.number(),
      you: v.union(vColor, v.null()),
      white: v.union(vPlayer, v.null()),
      black: v.union(vPlayer, v.null()),
      fen: v.union(v.string(), v.null()),
      moves: v.array(v.object({ san: v.string(), from: v.number(), to: v.number() })),
      whiteMs: v.number(),
      blackMs: v.number(),
      turnStartedAt: v.union(v.number(), v.null()),
      drawOffer: v.union(v.literal("you"), v.literal("opponent"), v.null()),
      result: v.union(
        v.null(),
        v.object({ winner: v.union(vColor, v.null()), reason: vChessEnd }),
      ),
    }),
  ),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const game = await ctx.db
      .query("chessGames")
      .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
      .unique();
    if (game === null) return null;

    const isPlayer = game.hostId === userId || game.guestId === userId;
    const player = async (id: Id<"users">) => ({ name: await displayName(ctx, id), isYou: id === userId });
    const started = game.whiteId !== undefined;
    const winner = game.winnerId === undefined ? null : game.winnerId === game.whiteId ? ("w" as const) : ("b" as const);

    return {
      code: game.code,
      variant: game.variant,
      phase: game.phase,
      role: isPlayer ? ("player" as const) : ("visitor" as const),
      isHost: game.hostId === userId,
      host: await player(game.hostId),
      guest: game.guestId ? await player(game.guestId) : null,
      initialMs: game.initialMs,
      incrementMs: game.incrementMs,
      you: colorOf(game, userId),
      white: started ? await player(game.whiteId!) : null,
      black: started ? await player(blackIdOf(game)) : null,
      fen: game.fen ?? null,
      moves: game.moves.map(({ san, from, to }) => ({ san, from, to })),
      whiteMs: game.whiteMs,
      blackMs: game.blackMs,
      turnStartedAt: game.phase === "playing" ? (game.turnStartedAt ?? null) : null,
      drawOffer: !game.drawOfferBy ? null : game.drawOfferBy === userId ? ("you" as const) : ("opponent" as const),
      result: game.phase === "finished" && game.endReason ? { winner, reason: game.endReason } : null,
    };
  },
});
