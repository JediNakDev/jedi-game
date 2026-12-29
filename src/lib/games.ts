import { ChessKnight, Hotel, Smartphone, SquareEqual, WholeWord, type LucideIcon } from "lucide-react";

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
  {
    slug: "chess",
    name: "Chess",
    description:
      "Real-time chess against a friend, on a clock you pick. Play the classic setup or Fischer Random, where the back row is shuffled.",
    icon: ChessKnight,
    color: "#f76b15",
  },
  {
    slug: "word-guess",
    name: "Word Guess",
    description:
      "A solo daily puzzle. Find the five-letter word in six tries, with green, yellow and gray clues. Practice words any time.",
    icon: WholeWord,
    color: "#30a46c",
  },
  {
    slug: "reality",
    name: "Reality",
    description:
      "Games you play by moving. Put one on a big screen and your phone becomes the controller: lift it to jump, swing it to bowl.",
    icon: Smartphone,
    color: "#8e4ec6",
  },
  {
    slug: "hotel-murder",
    name: "Hotel Murder",
    description:
      "One murderer, a hotel full of suspects. Check in on your phones, act in secret and follow the investigation on one big screen.",
    icon: Hotel,
    color: "var(--hotel-rose)",
  },
];
