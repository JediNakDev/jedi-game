import type { Color, PieceType } from "../../../convex/lib/chess";

// Chunky, flat pieces drawn for Jedi Games on a 45×45 grid. White pieces are
// paper with an ink outline; black pieces are ink with a paper inner line.

const BASE = <path d="M11 39.5h23a1.5 1.5 0 0 0 1.5-1.5v-2.5a1.5 1.5 0 0 0-1.5-1.5H11a1.5 1.5 0 0 0-1.5 1.5V38a1.5 1.5 0 0 0 1.5 1.5Z" />;

const SHAPES: Record<PieceType, React.ReactNode> = {
  p: (
    <>
      {BASE}
      <path d="M15 34c0-6 2.8-10 5-11.5h5C27.2 24 30 28 30 34Z" />
      <ellipse cx="22.5" cy="21.5" rx="6.5" ry="2.2" />
      <circle cx="22.5" cy="14" r="5.5" />
    </>
  ),
  r: (
    <>
      {BASE}
      <path d="M14 34l1.2-16h14.6L31 34Z" />
      <path d="M12.5 18.5h20v-2H12.5Z" />
      <path d="M12.5 16.5V9h4.2v3.2h3.6V9h4.4v3.2h3.6V9h4.2v7.5Z" />
    </>
  ),
  n: (
    <>
      {BASE}
      <path d="M13 34c0-5 3.5-8.3 6.8-11.2-2.6.6-4.6 2-6.2 3.8-1.6.2-3-1-3.1-2.6.9-4.8 4.5-9.5 8.4-12.3l-.4-3.7 3.2 2.1 2-3.6 1.6 4.4C32 12.8 34.2 20 33 34Z" />
      <circle cx="20.3" cy="15.2" r="1.3" className="detail" />
    </>
  ),
  b: (
    <>
      {BASE}
      <path d="M14.5 34c0-3 1.6-5.1 3.6-6.4-2-2.1-3.1-4.7-3.1-7.4 0-4.4 3.5-8.4 7.5-10.7 4 2.3 7.5 6.3 7.5 10.7 0 2.7-1.1 5.3-3.1 7.4 2 1.3 3.6 3.4 3.6 6.4Z" />
      <circle cx="22.5" cy="7.5" r="2.6" />
      <path d="M24.8 15.3 20.4 21.8" className="detail" fill="none" />
    </>
  ),
  q: (
    <>
      {BASE}
      <path d="M12.5 34 10 15.5l6.4 9 2.2-11.2 3.9 10.2 3.9-10.2 2.2 11.2 6.4-9L32.5 34Z" />
      <circle cx="10" cy="13.5" r="2.4" />
      <circle cx="18.6" cy="11.3" r="2.4" />
      <circle cx="26.4" cy="11.3" r="2.4" />
      <circle cx="35" cy="13.5" r="2.4" />
      <path d="M14 29.5h17" className="detail" fill="none" />
    </>
  ),
  k: (
    <>
      {BASE}
      <path d="M13 34c-1.5-5.4-1.7-12.4 3.6-13.4 2.3-.4 4.4.6 5.9 2.4 1.5-1.8 3.6-2.8 5.9-2.4 5.3 1 5.1 8 3.6 13.4Z" />
      <path d="M21 20.5V13h-3.3V9.8H21V6.5h3v3.3h3.3V13H24v7.5Z" />
      <path d="M14.5 29.5h16" className="detail" fill="none" />
    </>
  ),
};

const STYLE: Record<Color, { fill: string; stroke: string; detail: string }> = {
  w: { fill: "#fbfbff", stroke: "#1d1b3f", detail: "#1d1b3f" },
  b: { fill: "#2a2850", stroke: "#100f26", detail: "#c9cbe0" },
};

export function PieceSvg({
  color,
  type,
  className,
  style,
}: {
  color: Color;
  type: PieceType;
  className?: string;
  style?: React.CSSProperties;
}) {
  const s = STYLE[color];
  return (
    <svg
      viewBox="0 0 45 45"
      aria-hidden
      className={className}
      fill={s.fill}
      stroke={s.stroke}
      strokeWidth={1.6}
      strokeLinejoin="round"
      strokeLinecap="round"
      style={{ "--detail": s.detail, ...style } as React.CSSProperties}
    >
      <g className="[&_.detail]:stroke-(--detail)">{SHAPES[type]}</g>
    </svg>
  );
}

export const PIECE_NAMES: Record<PieceType, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
