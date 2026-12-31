import {
  Bowling,
  ChessKnight,
  ChessRook,
  Footprints,
  Gem,
  Hotel,
  MoonStar,
  SquareEqual,
  WholeWord,
  type LucideIcon,
} from "lucide-react";

import { VARIANTS } from "@/components/chess/variants";
import { REALITY_GAMES } from "@/components/reality/games";

export type Game = {
  slug: string;
  name: string;
  tag?: "Boardgame" | "Chess" | "Reality";
  description: string;
  icon: LucideIcon;
  /** Cartridge color. */
  color: string;
};

export const games: Game[] = [
  {
    slug: "eq-guess",
    name: "Equation Guess",
    description:
      "Two players, two hidden equations. Crack your opponent's nine-cell equation from green, yellow and red clues before they crack yours.",
    icon: SquareEqual,
    color: "#3e63dd",
  },
  ...VARIANTS.map((variant): Game => ({
    slug: `chess/${variant.slug}`,
    tag: "Chess",
    name: variant.key === "classic" ? "Classic Chess" : variant.name,
    description: variant.tagline,
    icon: variant.key === "classic" ? ChessKnight : ChessRook,
    color: variant.color,
  })),
  {
    slug: "word-guess",
    name: "Word Guess",
    description:
      "A solo daily puzzle. Find the five-letter word in six tries, with green, yellow and gray clues. Practice words any time.",
    icon: WholeWord,
    color: "#30a46c",
  },
  {
    slug: "reality/dino-run",
    tag: "Reality",
    ...REALITY_GAMES["dino-run"],
    icon: Footprints,
  },
  {
    slug: "reality/bowling",
    tag: "Reality",
    ...REALITY_GAMES.bowling,
    icon: Bowling,
  },
  {
    slug: "hotel-murder",
    tag: "Boardgame",
    name: "Hotel Murder",
    description:
      "Four days to find the murderer’s room. Compare clues, bluff and vote by day with 4–12 phones and one shared screen.",
    icon: Hotel,
    color: "var(--hotel-rose)",
  },
  {
    slug: "gem-guild",
    tag: "Boardgame",
    name: "Gem Guild",
    description:
      "Collect gems, buy cards and win patrons. First to 15 points, then everyone finishes their round. Play with 2–4 phones and one shared screen.",
    icon: Gem,
    color: "var(--gem-gold)",
  },
  {
    slug: "werewolf",
    tag: "Boardgame",
    name: "Werewolf",
    description:
      "Wolves hunt at night. Find the pack before it takes over your village. Play with 4–12 phones and one shared screen.",
    icon: MoonStar,
    color: "var(--wolf-pine)",
  },
];
