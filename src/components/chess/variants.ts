export type VariantKey = "classic" | "fischerRandom";

export type Variant = {
  key: VariantKey;
  /** URL segment: /games/chess/<slug>. */
  slug: string;
  name: string;
  tagline: string;
  description: string;
  color: string;
};

export const VARIANTS: Variant[] = [
  {
    key: "classic",
    slug: "classic",
    name: "Classic",
    tagline: "Play a friend from the standard starting position. Choose your clock and how much time each move adds.",
    description: "Standard chess from the usual starting position, with castling, en passant and promotion.",
    color: "var(--player-orange)",
  },
  {
    key: "fischerRandom",
    slug: "fischer-random",
    name: "Fischer Random",
    tagline: "Play Chess960 with a friend. Both sides start with the same shuffled back row, drawn from 960 positions.",
    description:
      "Also called Chess960. The pieces behind the pawns start in one of 960 shuffled orders, the same for both sides, so opening theory goes out the window.",
    color: "var(--player-red)",
  },
];

export const variantBySlug = (slug: string) => VARIANTS.find((v) => v.slug === slug) ?? null;
export const variantByKey = (key: VariantKey) => VARIANTS.find((v) => v.key === key)!;

// --- Clocks ---------------------------------------------------------------------

export const MINUTE_PRESETS = [10, 5, 3];
export const INCREMENT_PRESETS = [10, 5, 0];
export const MAX_MINUTES = 180;
export const MAX_INCREMENT = 60;

export type ClockSetting = { initialMs: number; incrementMs: number };
export const DEFAULT_CLOCK: ClockSetting = { initialMs: 10 * 60_000, incrementMs: 0 };

/** "10 + 5", "3 + 0", "1½ + 0". */
export function clockText({ initialMs, incrementMs }: ClockSetting) {
  const minutes = initialMs / 60_000;
  const m = Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
  return `${m} + ${incrementMs / 1000}`;
}

/** "10 minutes each, plus 5 seconds a move." */
export function clockSentence({ initialMs, incrementMs }: ClockSetting) {
  const minutes = initialMs / 60_000;
  const each = `${minutes} minute${minutes === 1 ? "" : "s"} each`;
  const inc = incrementMs / 1000;
  return incrementMs ? `${each}, plus ${inc} second${inc === 1 ? "" : "s"} a move.` : `${each}, no increment.`;
}
