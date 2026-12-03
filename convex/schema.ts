import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    // Display name from Google. Password and guest users go by their username.
    name: v.optional(v.string()),
  }),

  // --- Match history ---------------------------------------------------------
  // gameHistory holds one row per player per finished match, the same for
  // every game. Its detailId points into the game's own history table, named
  // by games.historyTable, which keeps whatever that game cares about.

  // Every game on the site.
  games: defineTable({
    slug: v.string(),
    name: v.string(),
    historyTable: v.literal("eqGuessHistory"),
  }).index("by_slug", ["slug"]),

  gameHistory: defineTable({
    userId: v.id("users"),
    gameId: v.id("games"),
    result: v.union(v.literal("win"), v.literal("draw"), v.literal("loss")),
    // Add each new game's history table to this union.
    detailId: v.union(v.id("eqGuessHistory")),
  })
    .index("by_user", ["userId"])
    .index("by_user_game", ["userId", "gameId"]),

  // One row per finished eq-guess match, shared by both players' history.
  eqGuessHistory: defineTable({
    matchId: v.id("eqGames"),
    hostId: v.id("users"),
    guestId: v.id("users"),
    winnerId: v.optional(v.id("users")),
    endReason: v.union(v.literal("solved"), v.literal("forfeit"), v.literal("noShow")),
    // Equations from the deciding attempt; missing if a player never locked one in.
    hostSecret: v.optional(v.string()),
    guestSecret: v.optional(v.string()),
    // Times the match was played; more than 1 means both players solved in the same round.
    attempts: v.number(),
    rounds: v.number(),
    strictGuesses: v.optional(v.boolean()),
  }).index("by_match", ["matchId"]),

  // --- eq-guess live matches ------------------------------------------------

  // One eq-guess match between two players.
  eqGames: defineTable({
    code: v.string(),
    hostId: v.id("users"),
    guestId: v.optional(v.id("users")),
    phase: v.union(
      v.literal("waiting"),
      v.literal("setup"),
      v.literal("guessing"),
      v.literal("finished"),
    ),
    // Room setting: guesses must be true equations, like secrets. Off by default.
    strictGuesses: v.optional(v.boolean()),
    // Bumped when both players solve in the same round and the match replays.
    attempt: v.number(),
    round: v.number(),
    phaseEndsAt: v.optional(v.number()),
    winnerId: v.optional(v.id("users")),
    endReason: v.optional(
      v.union(v.literal("solved"), v.literal("forfeit"), v.literal("noShow")),
    ),
  }).index("by_code", ["code"]),

  eqSecrets: defineTable({
    gameId: v.id("eqGames"),
    userId: v.id("users"),
    attempt: v.number(),
    equation: v.string(),
  }).index("by_game_attempt", ["gameId", "attempt"]),

  eqGuesses: defineTable({
    gameId: v.id("eqGames"),
    userId: v.id("users"),
    attempt: v.number(),
    round: v.number(),
    guess: v.string(),
    // Filled in when the round ends, so nobody sees clues early.
    marks: v.optional(v.string()),
  }).index("by_game_attempt", ["gameId", "attempt"]),
});
