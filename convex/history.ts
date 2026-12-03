import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

type CatalogEntry = Pick<Doc<"games">, "slug" | "name" | "historyTable">;

/** The game's row in the games table, added the first time a match of it finishes. */
async function gameIdFor(ctx: MutationCtx, entry: CatalogEntry) {
  const game = await ctx.db
    .query("games")
    .withIndex("by_slug", (q) => q.eq("slug", entry.slug))
    .unique();
  return game?._id ?? (await ctx.db.insert("games", entry));
}

/**
 * Writes one gameHistory row per player for a finished match. With no
 * winner, everyone draws.
 */
export async function recordResults(
  ctx: MutationCtx,
  entry: CatalogEntry,
  detailId: Doc<"gameHistory">["detailId"],
  playerIds: Id<"users">[],
  winnerId: Id<"users"> | undefined,
) {
  const gameId = await gameIdFor(ctx, entry);
  for (const userId of playerIds) {
    const result = winnerId === undefined ? "draw" : winnerId === userId ? "win" : "loss";
    await ctx.db.insert("gameHistory", { userId, gameId, result, detailId });
  }
}
