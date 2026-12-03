import { SquareEqual, type LucideIcon } from "lucide-react";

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
];
