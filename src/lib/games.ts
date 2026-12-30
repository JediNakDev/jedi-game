import {
  Bowling,
  ChessKnight,
  ChessRook,
  Footprints,
  Crown,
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
  ...VARIANTS.map((variant) => ({
    slug: `chess/${variant.slug}`,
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
    ...REALITY_GAMES["dino-run"],
    icon: Footprints,
  },
  {
    slug: "reality/bowling",
    ...REALITY_GAMES.bowling,
    icon: Bowling,
  },
  {
    slug: "hotel-murder",
    name: "Hotel Murder",
    description:
      "One murderer, a hotel full of suspects. Check in on your phones, act in secret and follow the investigation on one big screen.",
    icon: Hotel,
    color: "var(--hotel-rose)",
  },
  {
    slug: "werewolf",
    name: "Werewolf",
    description:
      "Wolves hunt at night. Find the pack before it takes over your village. Play with 4–12 phones and one shared screen.",
    icon: MoonStar,
    color: "var(--wolf-pine)",
  },
  {
    slug: "velvet-coup",
    name: "Velvet Coup",
    description:
      "Claim a royal house, call a bluff and collect the most seals in five rounds. For 3–12 players on phones.",
    icon: Crown,
    color: "var(--court-gold)",
  },
];
