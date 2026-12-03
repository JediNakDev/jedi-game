import {
  Swords,
  Rocket,
  Puzzle,
  Ghost,
  Car,
  Crown,
  Gem,
  Brain,
  Target,
  type LucideIcon,
} from "lucide-react";

export type Game = {
  slug: string;
  name: string;
  description: string;
  icon: LucideIcon;
};

export const games: Game[] = [
  { slug: "blade-duel", name: "Blade Duel", description: "Read your opponent and strike first in fast one-on-one sword fights.", icon: Swords },
  { slug: "orbit-runner", name: "Orbit Runner", description: "Slingshot around planets and dodge debris on the way to the outer rim.", icon: Rocket },
  { slug: "tile-shift", name: "Tile Shift", description: "Slide tiles into place to rebuild the picture in as few moves as possible.", icon: Puzzle },
  { slug: "haunt-house", name: "Haunt House", description: "Sneak through a mansion of restless ghosts without making a sound.", icon: Ghost },
  { slug: "drift-city", name: "Drift City", description: "Chain drifts through neon streets to keep your combo meter alive.", icon: Car },
  { slug: "kingmaker", name: "Kingmaker", description: "Build alliances and outmaneuver rivals in a short game of crowns.", icon: Crown },
  { slug: "gem-cascade", name: "Gem Cascade", description: "Match three or more gems and set off chain reactions down the board.", icon: Gem },
  { slug: "mind-grid", name: "Mind Grid", description: "Daily logic grids that start easy and end with a real head-scratcher.", icon: Brain },
  { slug: "bullseye", name: "Bullseye", description: "Account for wind and distance to land arrows dead center.", icon: Target },
];
