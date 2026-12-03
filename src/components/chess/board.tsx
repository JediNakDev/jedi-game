"use client";

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import {
  fileOf,
  findMove,
  inCheck,
  kingSquare,
  kingTarget,
  legalMoves,
  parseFen,
  rankOf,
  squareName,
  uci,
  type Color,
  type Move,
  type PieceType,
} from "../../../convex/lib/chess";
import { cn } from "@/lib/utils";
import { PIECE_NAMES, PieceSvg } from "./pieces";

/** Display cell (row 0 at the top, col 0 on the left) for a square, given who sits at the bottom. */
function cellOf(sq: number, orientation: Color) {
  return orientation === "w" ? { row: 7 - rankOf(sq), col: fileOf(sq) } : { row: rankOf(sq), col: 7 - fileOf(sq) };
}
function squareAtCell(row: number, col: number, orientation: Color) {
  return orientation === "w" ? (7 - row) * 8 + col : row * 8 + (7 - col);
}

const cellStyle = (row: number, col: number): CSSProperties => ({ left: `${col * 12.5}%`, top: `${row * 12.5}%` });
const isLight = (sq: number) => (fileOf(sq) + rankOf(sq)) % 2 === 1;

export type LastMove = { from: number; to: number; san: string };

/** Where pieces landed in the last move, and where they came from, so they can slide in. */
function slides(last: LastMove | null) {
  if (!last) return new Map<number, number>();
  if (last.san.startsWith("O-O")) {
    const back = rankOf(last.from) * 8;
    const long = last.san.startsWith("O-O-O");
    return new Map([
      [back + (long ? 2 : 6), last.from],
      [back + (long ? 3 : 5), last.to],
    ]);
  }
  return new Map([[last.to, last.from]]);
}

const PROMOTIONS: PieceType[] = ["q", "r", "b", "n"];

/**
 * The chess board. Move by tapping a piece and then a square, or by dragging.
 * Legal moves come from the shared engine; the server checks them again.
 */
export function Board({
  fen,
  orientation,
  movable,
  lastMove,
  ply,
  onMove,
}: {
  fen: string;
  orientation: Color;
  /** The color the viewer may move right now, or null to only watch. */
  movable: Color | null;
  lastMove: LastMove | null;
  /** Moves played so far; a new ply replays the slide. */
  ply: number;
  onMove?: (uci: string) => void;
}) {
  const pos = useMemo(() => parseFen(fen), [fen]);
  const legal = useMemo(() => (movable === pos.turn ? legalMoves(pos) : []), [pos, movable]);
  const check = inCheck(pos) ? kingSquare(pos.board, pos.turn) : null;

  // Selection and promotion belong to one position; a new fen clears them.
  const [picked, setPicked] = useState<{ fen: string; sq: number } | null>(null);
  const selected = picked?.fen === fen ? picked.sq : null;
  const [promo, setPromo] = useState<{ fen: string; from: number; to: number } | null>(null);
  const promotion = promo?.fen === fen ? promo : null;
  const [drag, setDrag] = useState<{ from: number; x: number; y: number; moved: boolean } | null>(null);
  // The ply a drag made: it lands where it was dropped, so it shouldn't slide.
  const [draggedPly, setDraggedPly] = useState(-1);
  const boardRef = useRef<HTMLDivElement>(null);

  const movesFrom = (sq: number | null) => (sq === null ? [] : legal.filter((m) => m.from === sq));
  const targets = new Map<number, Move>();
  for (const m of movesFrom(selected ?? drag?.from ?? null)) {
    targets.set(kingTarget(m), m);
    if (m.castle) targets.set(m.to, m);
  }

  function attempt(from: number, to: number, dragged: boolean) {
    const options = legal.filter((m) => m.from === from && (m.to === to || kingTarget(m) === to));
    if (options.length === 0) return false;
    if (options.some((m) => m.promotion)) {
      setPromo({ fen, from, to });
      return true;
    }
    const move = findMove(pos, from, to);
    if (!move) return false;
    if (dragged) setDraggedPly(ply + 1);
    setPicked(null);
    onMove?.(uci(move));
    return true;
  }

  function tap(sq: number) {
    if (promotion) return;
    if (selected !== null && targets.has(sq) && attempt(selected, sq, false)) return;
    const piece = pos.board[sq];
    if (piece && piece.color === movable && movable === pos.turn && sq !== selected) setPicked({ fen, sq });
    else setPicked(null);
  }

  function pointAt(e: ReactPointerEvent) {
    const rect = boardRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const col = Math.floor((x / rect.width) * 8);
    const row = Math.floor((y / rect.height) * 8);
    const inside = col >= 0 && col < 8 && row >= 0 && row < 8;
    return { x: x / rect.width, y: y / rect.height, sq: inside ? squareAtCell(row, col, orientation) : null };
  }

  function onPointerDown(e: ReactPointerEvent) {
    if (e.button !== 0 || promotion) return;
    const { x, y, sq } = pointAt(e);
    if (sq === null) return;
    const piece = pos.board[sq];
    const ours = piece && piece.color === movable && movable === pos.turn;
    if (ours && !(selected !== null && targets.has(sq) && targets.get(sq)!.castle)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ from: sq, x, y, moved: false });
      if (sq !== selected) setPicked({ fen, sq });
      return;
    }
    tap(sq);
  }

  function onPointerMove(e: ReactPointerEvent) {
    if (!drag) return;
    const { x, y } = pointAt(e);
    const moved = drag.moved || Math.hypot(x - drag.x, y - drag.y) > 0.02;
    setDrag({ ...drag, x, y, moved });
  }

  function onPointerUp(e: ReactPointerEvent) {
    if (!drag) return;
    const { sq } = pointAt(e);
    setDrag(null);
    if (sq === null || sq === drag.from) return;
    if (!attempt(drag.from, sq, drag.moved) && drag.moved) setPicked(null);
  }

  const slid = ply === draggedPly ? new Map<number, number>() : slides(lastMove);
  const lastSquares = lastMove ? [lastMove.from, lastMove.to] : [];

  return (
    <div
      ref={boardRef}
      className="relative aspect-square w-full touch-none overflow-hidden rounded-xl shadow-[0_0_0_1px_var(--border),0_10px_30px_-12px_rgb(0_0_0/0.35)] select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      role="grid"
      aria-label={`Chess board, ${pos.turn === "w" ? "white" : "black"} to move`}
    >
      {/* Squares, highlights and coordinates. */}
      {Array.from({ length: 64 }, (_, i) => {
        const row = Math.floor(i / 8);
        const col = i % 8;
        const sq = squareAtCell(row, col, orientation);
        const light = isLight(sq);
        const piece = pos.board[sq];
        const target = targets.get(sq);
        return (
          <button
            key={sq}
            type="button"
            tabIndex={movable ? 0 : -1}
            aria-label={`${squareName(sq)}${piece ? `, ${piece.color === "w" ? "white" : "black"} ${PIECE_NAMES[piece.type]}` : ""}`}
            onClick={(e) => {
              if (e.detail === 0) tap(sq);
            }}
            className="absolute size-[12.5%] outline-none focus-visible:z-20 focus-visible:shadow-[inset_0_0_0_3px_var(--ring)]"
            style={{ ...cellStyle(row, col), background: light ? "var(--board-light)" : "var(--board-dark)" }}
          >
            {lastSquares.includes(sq) ? <span className="absolute inset-0 bg-(--board-last)" /> : null}
            {sq === selected ? <span className="absolute inset-0 bg-(--board-select)" /> : null}
            {sq === check ? (
              <span className="absolute inset-0 bg-[radial-gradient(circle,rgb(255_40_60/0.9)_0%,rgb(255_40_60/0.45)_45%,transparent_72%)]" />
            ) : null}
            {target ? (
              piece ? (
                <span className="absolute inset-[4%] rounded-full shadow-[inset_0_0_0_0.35rem_var(--board-hint)]" />
              ) : (
                <span className="absolute inset-[35%] rounded-full bg-(--board-hint)" />
              )
            ) : null}
            {col === 0 ? (
              <span
                className="absolute top-[3%] left-[5%] text-[clamp(0.5rem,1.6vw,0.75rem)] leading-none font-bold"
                style={{ color: light ? "var(--board-ink-light)" : "var(--board-ink-dark)" }}
              >
                {rankOf(sq) + 1}
              </span>
            ) : null}
            {row === 7 ? (
              <span
                className="absolute right-[6%] bottom-[3%] text-[clamp(0.5rem,1.6vw,0.75rem)] leading-none font-bold"
                style={{ color: light ? "var(--board-ink-light)" : "var(--board-ink-dark)" }}
              >
                {"abcdefgh"[fileOf(sq)]}
              </span>
            ) : null}
          </button>
        );
      })}

      {/* Pieces sit on top, so they can slide between squares. */}
      {pos.board.map((piece, sq) => {
        if (!piece) return null;
        const { row, col } = cellOf(sq, orientation);
        const from = slid.get(sq);
        const dragging = drag?.from === sq && drag.moved;
        const start = from === undefined ? null : cellOf(from, orientation);
        return (
          <PieceSvg
            key={from === undefined ? sq : `${ply}-${sq}`}
            color={piece.color}
            type={piece.type}
            className={cn(
              "pointer-events-none absolute size-[12.5%] p-[0.6%]",
              start && "anim-slide z-10",
              dragging && "z-30 opacity-30",
            )}
            style={{
              ...cellStyle(row, col),
              ...(start ? { "--sx": `${(start.col - col) * 100}%`, "--sy": `${(start.row - row) * 100}%` } : {}),
            }}
          />
        );
      })}

      {drag?.moved && pos.board[drag.from] ? (
        <PieceSvg
          color={pos.board[drag.from]!.color}
          type={pos.board[drag.from]!.type}
          className="pointer-events-none absolute z-40 size-[12.5%] -translate-x-1/2 -translate-y-1/2 scale-125 p-[0.6%] drop-shadow-[0_6px_6px_rgb(0_0_0/0.35)]"
          style={{ left: `${drag.x * 100}%`, top: `${drag.y * 100}%` }}
        />
      ) : null}

      {promotion ? (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/45" onPointerDown={(e) => e.stopPropagation()}>
          <div className="anim-pop flex flex-col items-center gap-3 rounded-2xl bg-card p-4 shadow-xl">
            <p className="font-bold">Promote to</p>
            <div className="flex gap-2">
              {PROMOTIONS.map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-label={PIECE_NAMES[type]}
                  className="grid size-14 place-items-center rounded-xl bg-muted outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring sm:size-16"
                  onClick={() => {
                    const move = findMove(pos, promotion.from, promotion.to, type);
                    setPromo(null);
                    setPicked(null);
                    if (move) onMove?.(uci(move));
                  }}
                >
                  <PieceSvg color={pos.turn} type={type} className="size-11 sm:size-12" />
                </button>
              ))}
            </div>
            <button type="button" className="text-sm text-muted-foreground underline" onClick={() => setPromo(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A small board that only shows a position, for cards and history. */
export function MiniBoard({ fen, className, label }: { fen: string; className?: string; label?: string }) {
  const board = useMemo(() => parseFen(fen).board, [fen]);
  return (
    <div
      role="img"
      aria-label={label ?? "Chess position"}
      className={cn("grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-lg", className)}
    >
      {Array.from({ length: 64 }, (_, i) => {
        const sq = squareAtCell(Math.floor(i / 8), i % 8, "w");
        const piece = board[sq];
        return (
          <span key={i} style={{ background: isLight(sq) ? "var(--board-light)" : "var(--board-dark)" }}>
            {piece ? <PieceSvg color={piece.color} type={piece.type} className="size-full p-[6%]" /> : null}
          </span>
        );
      })}
    </div>
  );
}
