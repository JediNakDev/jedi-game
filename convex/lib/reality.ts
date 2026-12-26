// Phone-to-screen pairing for Reality games, shared by the server and the browser.

/** How often a phone says it's still there. */
export const PAD_BEAT_MS = 5_000;
/** A phone that has been quiet this long counts as gone. */
export const PAD_TIMEOUT_MS = 15_000;

/** Each player gets a lane, and this is how many fit on a screen. Bowling's stand side by side. */
export const MAX_PLAYERS = { "dino-run": 3, bowling: 5 } as const;

/** The colors a player can pick, as stored. Each is a --player-<color> variable. */
export const PLAYER_COLORS = ["purple", "blue", "teal", "lime", "yellow", "orange", "red", "pink", "gray"] as const;
export type PlayerColor = (typeof PLAYER_COLORS)[number];
