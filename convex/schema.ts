import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { vMark, vSetup, vSpecial } from "./lib/hotelMurder";
import { village, wolfRole } from "./lib/werewolf";

// Existing records must still validate. No active game writes this format.
const archivedParty = v.object({
  kind: v.literal("velvet-coup"),
  players: v.array(
    v.object({
      house: v.number(),
      score: v.number(),
      choice: v.optional(v.number()),
      claim: v.optional(v.number()),
      report: v.optional(v.string()),
    }),
  ),
  winners: v.optional(v.array(v.number())),
});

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

/** The games on the Reality shelf. */
export const vRealityGame = v.union(v.literal("dino-run"), v.literal("bowling"));

export const vPlayerColor = v.union(
  v.literal("purple"),
  v.literal("blue"),
  v.literal("teal"),
  v.literal("lime"),
  v.literal("yellow"),
  v.literal("orange"),
  v.literal("red"),
  v.literal("pink"),
  v.literal("gray"),
);
/** What a phone's player is doing: waiting, set for the next round, in this one, or out of it. */
export const vPadState = v.union(v.literal("idle"), v.literal("ready"), v.literal("running"), v.literal("out"));

// The last two roles are retained for previous matches and their history.
const vHotelRole = v.union(v.literal("Murderer"), v.literal("Tourist"), vSpecial, v.literal("Doctor"), v.literal("Guest"));

export default defineSchema({
  users: defineTable({
    // Display name the player picked, or their Google first name. Without one,
    // password and guest users go by their username.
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
    historyTable: v.union(
      v.literal("eqGuessHistory"),
      v.literal("chessHistory"),
      v.literal("wordGuessHistory"),
      v.literal("realityHistory"),
      v.literal("hotelHistory"),
      v.literal("werewolfHistory"),
      v.literal("velvetHistory"),
      v.literal("gemGuildHistory"),
    ),
  }).index("by_slug", ["slug"]),

  gameHistory: defineTable({
    userId: v.id("users"),
    gameId: v.id("games"),
    // "played" is for games with a score but nothing to win or lose.
    result: v.union(v.literal("win"), v.literal("draw"), v.literal("loss"), v.literal("played")),
    // Add each new game's history table to this union.
    detailId: v.union(
      v.id("eqGuessHistory"),
      v.id("chessHistory"),
      v.id("wordGuessHistory"),
      v.id("realityHistory"),
      v.id("hotelHistory"),
      v.id("werewolfHistory"),
      v.id("velvetHistory"),
      v.id("gemGuildHistory"),
    ),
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

  // One row per finished run of a Reality game.
  realityHistory: defineTable({
    roomId: v.id("realityRooms"),
    game: vRealityGame,
    userId: v.id("users"),
    score: v.number(),
    // It beat every earlier run by this player.
    newBest: v.boolean(),
    // Dino Run counts jumps, Bowling strikes and spares.
    jumps: v.optional(v.number()),
    strikes: v.optional(v.number()),
    spares: v.optional(v.number()),
    durationMs: v.number(),
    // Played with a phone rather than the keyboard.
    byPhone: v.boolean(),
    // Everyone else in the round; missing for a run alone.
    rivals: v.optional(v.array(v.object({ userId: v.id("users"), score: v.number() }))),
  }).index("by_user_game_score", ["userId", "game", "score"]),

  hotelHistory: defineTable({
    gameId: v.id("hotels"),
    role: vHotelRole,
    room: v.number(),
    days: v.number(),
    murderer: v.string(),
  }),

  werewolfHistory: defineTable({
    gameId: v.id("hotels"),
    role: wolfRole,
    nights: v.number(),
    wolves: v.array(v.string()),
  }),
  // Archived results are excluded from match history and totals.
  velvetHistory: defineTable({
    gameId: v.id("hotels"),
    score: v.number(),
    winners: v.array(v.string()),
  }),

  gemGuildGames: defineTable({
    code: v.string(),
    hostId: v.id("users"),
    phase: v.union(v.literal("waiting"), v.literal("playing"), v.literal("finished")),
    turnLimit: v.number(),
    winningPoints: v.optional(v.number()),
    turn: v.number(),
    deadline: v.optional(v.number()),
    seats: v.array(v.object({ userId: v.id("users"), token: v.string(), name: v.string() })),
    state: v.optional(v.object({
      supply: v.array(v.number()),
      rows: v.array(v.array(v.number())),
      decks: v.array(v.array(v.number())),
      patrons: v.array(v.number()),
      players: v.array(v.object({
        tokens: v.array(v.number()), cards: v.array(v.number()), reserved: v.array(v.number()),
        patrons: v.array(v.number()), turns: v.number(), misses: v.number(),
        left: v.optional(v.boolean()),
      })),
      current: v.number(), finished: v.boolean(), endAt: v.union(v.number(), v.null()),
      lastMove: v.string(), rounds: v.number(),
    })),
    historyWritten: v.boolean(),
  }).index("by_code", ["code"]),

  gemGuildHistory: defineTable({
    gameId: v.id("gemGuildGames"),
    userId: v.id("users"),
    points: v.number(),
    cardCount: v.number(),
    rounds: v.number(),
  }).index("by_game", ["gameId"]),

  // Shared party room. Older rooms and Hotel Murder use the original players field.
  hotels: defineTable({
    party: v.optional(v.union(village, archivedParty)),
    code: v.string(),
    hostId: v.id("users"),
    setup: v.optional(vSetup),
    marks: v.optional(v.array(vMark)),
    // Legacy: the role called during a sequential night. Nights now run in parallel.
    call: v.optional(v.string()),
    // Legacy: the separate vote phase's timer. Voting now opens with the day.
    duskSeconds: v.optional(v.number()),
    nightSeconds: v.number(),
    daySeconds: v.number(),
    phase: v.union(v.literal("waiting"), v.literal("night"), v.literal("day"), v.literal("dusk"), v.literal("finished")),
    turn: v.number(),
    day: v.number(),
    deadline: v.optional(v.number()),
    news: v.array(v.string()),
    ending: v.optional(v.union(v.literal("caught"), v.literal("alone"), v.literal("escaped"), v.literal("drunk"))),
    seats: v.array(v.object({ userId: v.id("users"), token: v.string(), name: v.string() })),
    // Parallel to seats during play. No phone receives this array.
    players: v.array(v.object({
      name: v.string(),
      role: vHotelRole,
      room: v.number(),
      out: v.boolean(),
      choice: v.optional(v.number()),
      lastGuard: v.optional(v.number()),
      clues: v.array(v.string()),
    })),
  }).index("by_code", ["code"]),

  // --- Reality ----------------------------------------------------------------

  // A screen showing a game. Its players' phones are in realityPads.
  realityRooms: defineTable({
    code: v.string(),
    game: vRealityGame,
    // Whoever opened the room on the screen.
    hostId: v.id("users"),
    phase: v.union(v.literal("ready"), v.literal("running"), v.literal("over")),
    // The round being played, or the next one. Bumped with a fresh seed after each.
    run: v.number(),
    seed: v.number(),
    seedAt: v.number(),
    // Phones in the current round, kept here so a player who leaves still gets a result.
    racers: v.optional(v.array(v.object({ padId: v.string(), userId: v.id("users") }))),
    // How the last round went. No padId means the screen's own keyboard.
    results: v.optional(
      v.array(
        v.object({
          padId: v.optional(v.string()),
          userId: v.id("users"),
          score: v.number(),
          newBest: v.boolean(),
          place: v.number(),
        }),
      ),
    ),
    // Unused. Rooms from before multiplayer kept their one phone and last score here.
    pad: v.optional(v.any()),
    last: v.optional(v.any()),
  }).index("by_code", ["code"]),

  // A phone paired with a room. Each has its own row, so phones never wait on each other.
  realityPads: defineTable({
    roomId: v.id("realityRooms"),
    // Random per phone tab, so one account can hold several phones and the screen.
    padId: v.string(),
    userId: v.id("users"),
    color: vPlayerColor,
    state: vPadState,
    // Rounds won since pairing.
    wins: v.number(),
    seenAt: v.number(),
    // Jumps relayed through the server while there's no direct connection.
    jumps: v.number(),
    // WebRTC handshake for the direct phone-to-screen connection.
    offer: v.optional(v.object({ id: v.string(), sdp: v.string() })),
    answer: v.optional(v.object({ id: v.string(), sdp: v.string() })),
  })
    .index("by_room", ["roomId"])
    .index("by_room_pad", ["roomId", "padId"]),

  // One player's side of a room's bowling game. Kept until the next game starts.
  bowlingLanes: defineTable({
    roomId: v.id("realityRooms"),
    // Missing for the screen's own keyboard.
    padId: v.optional(v.string()),
    userId: v.id("users"),
    color: vPlayerColor,
    // Where the player is standing and aiming, for the screen to show.
    stand: v.number(),
    aim: v.number(),
    throws: v.array(
      v.object({
        stand: v.number(),
        aim: v.number(),
        speed: v.number(),
        spin: v.number(),
        // The pins still up, one bit each, and how many this ball took.
        left: v.number(),
        down: v.number(),
      }),
    ),
    // When the last throw has played out on the screen.
    busyUntil: v.number(),
  }).index("by_room_pad", ["roomId", "padId"]),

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
