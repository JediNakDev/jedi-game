// Phone-to-screen pairing for Reality games, shared by the server and the browser.

/** How often a phone says it's still there. */
export const PAD_BEAT_MS = 5_000;
/** A phone that has been quiet this long counts as gone. */
export const PAD_TIMEOUT_MS = 15_000;

/** Each player gets a lane, and more than three don't fit on a screen. */
export const MAX_PLAYERS = 3;

/** The colors a player can pick, as stored. Each is a --dino-<color> variable. */
export const DINO_COLORS = ["purple", "blue", "teal", "lime", "yellow", "orange", "red", "pink", "gray"] as const;
export type DinoColor = (typeof DINO_COLORS)[number];
