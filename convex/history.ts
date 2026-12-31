import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { displayName } from "./users";

type CatalogEntry = Pick<Doc<"games">, "slug" | "name" | "historyTable">;

/** The game's row in the games table, added the first time a match of it finishes. */
async function gameIdFor(ctx: MutationCtx, entry: CatalogEntry) {
  const game = await ctx.db
    .query("games")
    .withIndex("by_slug", (q) => q.eq("slug", entry.slug))
    .unique();
  if (game === null) return await ctx.db.insert("games", entry);
  // The code is the source of truth, so a renamed game updates its row.
  if (game.name !== entry.name || game.historyTable !== entry.historyTable) {
    await ctx.db.patch(game._id, { name: entry.name, historyTable: entry.historyTable });
  }
  return game._id;
}

/**
 * Writes one gameHistory row per player for a finished match. With no
 * winner, everyone draws. Solo games pass their one player and whether they
 * won: `winnerId` undefined then means a loss, not a draw.
 */
export async function recordResults(
  ctx: MutationCtx,
  entry: CatalogEntry,
  detailId: Doc<"gameHistory">["detailId"],
  playerIds: Id<"users">[],
  winnerId: Id<"users"> | undefined,
) {
  const gameId = await gameIdFor(ctx, entry);
  const solo = playerIds.length === 1;
  for (const userId of playerIds) {
    const result = winnerId === userId ? "win" : winnerId === undefined && !solo ? "draw" : "loss";
    await ctx.db.insert("gameHistory", { userId, gameId, result, detailId });
  }
}

/**
 * Writes one player's gameHistory row, for games where each player has their
 * own detail row. "played" is for a score with nobody to beat.
 */
export async function recordResult(
  ctx: MutationCtx,
  entry: CatalogEntry,
  detailId: Doc<"gameHistory">["detailId"],
  userId: Id<"users">,
  result: Doc<"gameHistory">["result"],
) {
  const gameId = await gameIdFor(ctx, entry);
  await ctx.db.insert("gameHistory", { userId, gameId, result, detailId });
}

// --- Reading history ----------------------------------------------------------

/** The caller's side of one finished Equation Guess match. */
async function eqGuessDetail(ctx: QueryCtx, match: Doc<"eqGuessHistory">, userId: Id<"users">) {
  const isHost = match.hostId === userId;
  const opponentId = isHost ? match.guestId : match.hostId;
  return {
    kind: "eqGuessHistory" as const,
    opponentName: await displayName(ctx, opponentId),
    yourSecret: (isHost ? match.hostSecret : match.guestSecret) ?? null,
    theirSecret: (isHost ? match.guestSecret : match.hostSecret) ?? null,
    endReason: match.endReason,
    rounds: match.rounds,
    attempts: match.attempts,
  };
}

/** The caller's side of one finished chess game. */
async function chessDetail(ctx: QueryCtx, match: Doc<"chessHistory">, userId: Id<"users">) {
  const color = match.whiteId === userId ? ("w" as const) : ("b" as const);
  return {
    kind: "chessHistory" as const,
    opponentName: await displayName(ctx, color === "w" ? match.blackId : match.whiteId),
    color,
    variant: match.variant,
    endReason: match.endReason,
    moves: match.sans.length,
    finalFen: match.finalFen,
    initialMs: match.initialMs,
    incrementMs: match.incrementMs,
  };
}

/** The caller's finished Word Guess game. */
function wordGuessDetail(match: Doc<"wordGuessHistory">) {
  return {
    kind: "wordGuessHistory" as const,
    mode: match.mode,
    day: match.day ?? null,
    answer: match.answer,
    guesses: match.guesses,
    marks: match.marks,
    won: match.won,
    hard: match.hard,
  };
}

/** The caller's finished run of a Reality game. */
async function realityDetail(ctx: QueryCtx, match: Doc<"realityHistory">) {
  return {
    kind: "realityHistory" as const,
    game: match.game,
    score: match.score,
    newBest: match.newBest,
    jumps: match.jumps ?? null,
    strikes: match.strikes ?? null,
    spares: match.spares ?? null,
    durationMs: match.durationMs,
    byPhone: match.byPhone,
    rivals: await Promise.all(
      (match.rivals ?? []).map(async (r) => ({ name: await displayName(ctx, r.userId), score: r.score })),
    ),
  };
}

function hotelDetail({ role, room, days, murderer }: Doc<"hotelHistory">) {
  return { kind: "hotelHistory" as const, role, room, days, murderer };
}

async function matchDetail(
  ctx: QueryCtx,
  table: Doc<"games">["historyTable"],
  id: Doc<"gameHistory">["detailId"],
  userId: Id<"users">,
) {
  switch (table) {
    case "eqGuessHistory":
      return eqGuessDetail(ctx, (await ctx.db.get(id as Id<"eqGuessHistory">))!, userId);
    case "chessHistory":
      return chessDetail(ctx, (await ctx.db.get(id as Id<"chessHistory">))!, userId);
    case "wordGuessHistory":
      return wordGuessDetail((await ctx.db.get(id as Id<"wordGuessHistory">))!);
    case "hotelHistory":
      return hotelDetail((await ctx.db.get(id as Id<"hotelHistory">))!);
    case "realityHistory":
      return realityDetail(ctx, (await ctx.db.get(id as Id<"realityHistory">))!);
    case "werewolfHistory": {
      const { role, nights, wolves } = (await ctx.db.get(id as Id<"werewolfHistory">))!;
      return { kind: table, role, nights, wolves } as const;
    }
    case "gemGuildHistory": {
      const { points, cardCount, rounds } = (await ctx.db.get(id as Id<"gemGuildHistory">))!;
      return { kind: table, points, cardCount, rounds } as const;
    }
  }
}

// Filter before pagination so archived matches never use a slot or affect totals.
async function visibleHistory(ctx: QueryCtx, userId: Id<"users">) {
  const archived = await ctx.db
    .query("games")
    .withIndex("by_slug", (q) => q.eq("slug", "velvet-coup"))
    .unique();
  const rows = ctx.db.query("gameHistory").withIndex("by_user", (q) => q.eq("userId", userId));
  return archived ? rows.filter((q) => q.neq(q.field("gameId"), archived._id)) : rows;
}

/** The signed-in player's finished matches across every game, newest first. */
export const mine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const userId = (await getAuthUserId(ctx)) as Id<"users"> | null;
    if (userId === null) return { page: [], isDone: true, continueCursor: "" };

    const results = await (await visibleHistory(ctx, userId)).order("desc").paginate(paginationOpts);

    const page = await Promise.all(
      results.page.map(async (row) => {
        const game = (await ctx.db.get(row.gameId))!;
        const detail = await matchDetail(ctx, game.historyTable, row.detailId, userId);
        return {
          id: row._id,
          playedAt: row._creationTime,
          result: row.result,
          game: { name: game.name, slug: game.slug },
          detail,
        };
      }),
    );
    return { ...results, page };
  },
});

/** Win, draw and loss totals for the signed-in player. Runs with only a score don't count. */
export const totals = query({
  args: {},
  returns: v.object({ win: v.number(), draw: v.number(), loss: v.number() }),
  handler: async (ctx) => {
    const counts = { win: 0, draw: 0, loss: 0 };
    const userId = (await getAuthUserId(ctx)) as Id<"users"> | null;
    if (userId === null) return counts;
    const rows = await (await visibleHistory(ctx, userId)).collect();
    for (const row of rows) if (row.result !== "played") counts[row.result]++;
    return counts;
  },
});
