// Dino Run's pixel art, drawn for the site. Each letter is one square pixel in
// the color COLORS gives it, so the canvas and the page draw the same picture.

export const COLORS = {
  b: "--dino-body",
  s: "--dino-spike",
  k: "--eq-red",
  w: "--card",
  g: "--eq-green",
} as const;
type Ink = keyof typeof COLORS;

const DINO_TOP = [
  "............bbbbbbbb..",
  "...........bbbbbbbbbb.",
  "...........kkkkkkkkkkk",
  ".........kkkkkkkkkkkkk",
  "........kk.bbbbbbbbbbb",
  "...........bbbbwwbbbbb",
  "..........sbbbbwwbbbbb",
  "...........bbbbbbbbbbb",
  "..........sbbbbbbbbbbb",
  "...........bbbbbb.....",
  ".........ssbbbbbbbbb..",
  "b.........bbbbbb......",
  "b.......ssbbbbbb......",
  "bb.......bbbbbbbbbb...",
  "bbb...ssbbbbbbbb..b...",
  "bbbb...bbbbbbbbb......",
  ".bbbbbbbbbbbbbbb......",
  "..bbbbbbbbbbbbbb......",
  "...bbbbbbbbbbbb.......",
  "....bbbbbbbbbb........",
];
const CRASHED_TOP = DINO_TOP.map((row, i) =>
  i === 4 ? "........kk.bbbwbbwbbbb" : i === 5 || i === 6 ? row.replace("bbbbwwbbbbb", "bbbbwwbbbbb") : i === 7 ? "...........bbbwbbwbbbb" : row,
);

export const SPRITES = {
  stand: [...DINO_TOP, "....bbb..bbb..........", "....bb....bb..........", "....bb....bb..........", "....bbb...bbb........."],
  stepA: [...DINO_TOP, "....bbb..bbb..........", "....bb....bbb.........", "....bb................", "....bbb..............."],
  stepB: [...DINO_TOP, "....bbb..bbb..........", ".....bbb..bb..........", "..........bb..........", "..........bbb........."],
  crashed: [...CRASHED_TOP, "....bbb..bbb..........", "....bb....bb..........", "....bb....bb..........", "....bbb...bbb........."],
  small: [
    "...ggg...",
    "...ggg...",
    "...ggg...",
    "...ggg.gg",
    "...ggg.gg",
    "gg.ggg.gg",
    "gg.ggg.gg",
    "gg.ggg.gg",
    "gg.gggggg",
    "gg.ggggg.",
    "gggggg...",
    ".ggggg...",
    "...ggg...",
    "...ggg...",
    "...ggg...",
    "...ggg...",
    "...ggg...",
    "...ggg...",
  ],
  tall: [
    ".....ggg.....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "gg..ggggg....",
    "ggg.ggggg....",
    "ggg.ggggg..gg",
    "ggg.ggggg.ggg",
    "ggg.ggggg.ggg",
    "ggg.ggggg.ggg",
    "ggg.ggggg.ggg",
    "ggggggggg.ggg",
    ".gggggggg.ggg",
    "..ggggggggggg",
    "....gggggggg.",
    "....ggggggg..",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
    "....ggggg....",
  ],
} as const satisfies Record<string, readonly string[]>;
export type SpriteName = keyof typeof SPRITES;

/** An SVG path for each color in a sprite, one unit per pixel. */
export function spritePaths(name: SpriteName): [Ink, string][] {
  const paths = new Map<Ink, string>();
  SPRITES[name].forEach((row, y) => {
    for (const run of row.matchAll(/([a-z])\1*/g)) {
      const ink = run[1] as Ink;
      const w = run[0].length;
      paths.set(ink, `${paths.get(ink) ?? ""}M${run.index} ${y}h${w}v1h-${w}z`);
    }
  });
  return [...paths];
}

export function PixelSprite({ name, className }: { name: SpriteName; className?: string }) {
  const rows = SPRITES[name];
  return (
    <svg viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" aria-hidden className={className}>
      {spritePaths(name).map(([ink, d]) => (
        <path key={ink} d={d} fill={`var(${COLORS[ink]})`} />
      ))}
    </svg>
  );
}
