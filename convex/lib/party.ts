import { MIN_PLAYERS } from "./hotelMurder";

export const games = {
  "hotel-murder": {
    title: "Hotel Murder",
    min: MIN_PLAYERS,
    first: "Night",
    second: "Discussion & vote",
    headline: "One guest is a killer.",
  },
  werewolf: {
    title: "Werewolf",
    min: 4,
    first: "Night",
    second: "Discussion & vote",
    headline: "The pack wakes at dusk.",
  },
  "velvet-coup": {
    title: "Velvet Coup",
    min: 3,
    first: "Claim",
    second: "Challenge",
    headline: "Which house do you serve?",
  },
};
export type PartyGame = keyof typeof games;
