import { MIN_PLAYERS } from "./hotelMurder";

export const games = {
  "hotel-murder": {
    title: "Hotel Murder",
    min: MIN_PLAYERS,
    first: "Night per role",
    second: "Discussion",
    headline: "One guest is a killer.",
  },
  werewolf: {
    title: "Werewolf",
    min: 4,
    first: "Night",
    second: "Discussion & vote",
    headline: "The pack wakes at dusk.",
  },
};
export type PartyGame = keyof typeof games;
