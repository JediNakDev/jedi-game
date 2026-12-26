import type { Room } from "./screen";

export type RealityGame = Room["game"];

/** The games on the Reality shelf, by the key their rooms store. */
export const REALITY_GAMES: Record<RealityGame, { name: string; description: string; color: string }> = {
  "dino-run": {
    name: "Dino Run",
    description: "Lift your phone, or jump for real, to get the dino over every cactus. Race up to two friends.",
    color: "#8e4ec6",
  },
};
