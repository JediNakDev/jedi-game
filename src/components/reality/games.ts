import type { Room } from "./screen";

export type RealityGame = Room["game"];

/** Motion games, by the key their rooms store. */
export const REALITY_GAMES: Record<
  RealityGame,
  {
    name: string;
    description: string;
    color: string;
    /** On the phone: what the player picks, and what to do then. */
    pick: string;
    how: string;
    /** Shown while the room is being made. */
    loading: string;
  }
> = {
  "dino-run": {
    name: "Dino Run",
    description: "Lift your phone, or jump for real, to get the dino over every cactus. Race up to two friends.",
    color: "var(--player-purple)",
    pick: "Dino color",
    how: "Pick your dino, then lift your phone quickly to make it jump. Jumping yourself works too.",
    loading: "Setting up the desert",
  },
  bowling: {
    name: "Bowling",
    description: "Hold the ball on your phone, swing your arm and let go. Up to five of you bowl side by side.",
    color: "var(--player-teal)",
    pick: "Ball color",
    how: "Pick your ball. You'll hold it on the screen, swing your arm like a real throw, and let go.",
    loading: "Polishing the lanes",
  },
};
