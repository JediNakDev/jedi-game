import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const vChessVariant = v.union(v.literal("classic"), v.literal("fischerRandom"));
export const vChessEnd = v.union(
  v.literal("checkmate"),
  v.literal("resign"),
  v.literal("timeout"),
  v.literal("stalemate"),
  v.literal("insufficient"),
  v.literal("fiftyMove"),
  v.literal("repetition"),
  v.literal("agreement"),
);

export const vWordMode = v.union(v.literal("daily"), v.literal("practice"));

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
    historyTable: v.union(v.literal("eqGuessHistory"), v.literal("chessHistory"), v.literal("wordGuessHistory")),
  }).index("by_slug", ["slug"]),

  gameHistory: defineTable({
    userId: v.id("users"),
    gameId: v.id("games"),
    result: v.union(v.literal("win"), v.literal("draw"), v.literal("loss")),
    // Add each new game's history table to this union.
    detailId: v.union(v.id("eqGuessHistory"), v.id("chessHistory"), v.id("wordGuessHistory")),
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
    // A room can host several matches, so a room can have several rows.
    attempts: v.number(),
    rounds: v.number(),
    strictGuesses: v.optional(v.boolean()),
  }).index("by_match", ["matchId"]),

  // One row per finished chess game, shared by both players' history.
  chessHistory: defineTable({
    matchId: v.id("chessGames"),
    variant: vChessVariant,
    whiteId: v.id("users"),
    blackId: v.id("users"),
    winnerId: v.optional(v.id("users")),
    endReason: vChessEnd,
    startFen: v.string(),
    finalFen: v.string(),
    // Every move in algebraic notation, like ["e4", "e5", "Nf3"].
    sans: v.array(v.string()),
    initialMs: v.number(),
    incrementMs: v.number(),
  }).index("by_match", ["matchId"]),

  // One row per finished Word Guess game.
  wordGuessHistory: defineTable({
    gameId: v.id("wordGames"),
    userId: v.id("users"),
    mode: vWordMode,
    // The player's local date, for daily words.
    day: v.optional(v.string()),
    answer: v.string(),
    guesses: v.array(v.string()),
    marks: v.array(v.string()),
    won: v.boolean(),
    hard: v.boolean(),
  })
    .index("by_game", ["gameId"])
    .index("by_user_mode_day", ["userId", "mode", "day"]),

  // --- Word Guess ------------------------------------------------------------

  // One solo game: the daily word for one date, or a practice word.
  wordGames: defineTable({
    userId: v.id("users"),
    mode: vWordMode,
    day: v.optional(v.string()),
    // Never sent to the browser until the game is over.
    answer: v.string(),
    hard: v.boolean(),
    guesses: v.array(v.object({ word: v.string(), marks: v.string() })),
    phase: v.union(v.literal("playing"), v.literal("won"), v.literal("lost")),
  }).index("by_user_mode_day", ["userId", "mode", "day"]),

  // A player's Word Guess preferences.
  wordPlayers: defineTable({
    userId: v.id("users"),
    hard: v.boolean(),
  }).index("by_user", ["userId"]),

  // --- Chess live games ------------------------------------------------------

  chessGames: defineTable({
    code: v.string(),
    variant: vChessVariant,
    hostId: v.id("users"),
    guestId: v.optional(v.id("users")),
    phase: v.union(v.literal("waiting"), v.literal("playing"), v.literal("finished")),
    // Clock settings, changeable by the host until the game starts.
    initialMs: v.number(),
    incrementMs: v.number(),
    // Set when the game starts. Colors are drawn at random.
    whiteId: v.optional(v.id("users")),
    startFen: v.optional(v.string()),
    fen: v.optional(v.string()),
    moves: v.array(v.object({ uci: v.string(), san: v.string(), from: v.number(), to: v.number() })),
    // Repetition key of every position so far, for threefold repetition.
    keys: v.array(v.string()),
    whiteMs: v.number(),
    blackMs: v.number(),
    // When the side to move's clock started running.
    turnStartedAt: v.optional(v.number()),
    drawOfferBy: v.optional(v.id("users")),
    winnerId: v.optional(v.id("users")),
    endReason: v.optional(vChessEnd),
  }).index("by_code", ["code"]),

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
      // Both players cracked it in the same round: both equations are shown
      // until both press Ready, then new equations are written.
      v.literal("tied"),
      v.literal("finished"),
    ),
    // Players who pressed Ready in the "tied" phase, or Play again once finished.
    // The attempt the current match started at; a room can host many matches.
    matchAttempt: v.optional(v.number()),
    readyIds: v.optional(v.array(v.id("users"))),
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
