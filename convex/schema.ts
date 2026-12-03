import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    // Display name from Google. Password and guest users go by their username.
    name: v.optional(v.string()),
  }),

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
