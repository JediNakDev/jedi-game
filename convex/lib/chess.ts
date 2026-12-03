// Chess rules for classic chess and Fischer Random (Chess960), shared by the
// Convex backend (which enforces them) and the browser (which shows legal
// moves). Written here instead of using a library because the permissive
// ones don't support Fischer Random castling.
//
// Squares are numbers 0-63: a1 = 0, h1 = 7, a8 = 56. Castling rights are
// kept as the files of the rooks that may still castle, so the same code
// handles both variants. Castling moves go from the king's square to the
// castling rook's square, as in UCI for Chess960.

export type Color = "w" | "b";
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type Piece = { color: Color; type: PieceType };
export type Position = {
  board: (Piece | null)[];
  turn: Color;
  /** Files (0-7) of rooks that can still castle, per color. */
  castling: { w: number[]; b: number[] };
  /** Square a pawn just skipped over, if it moved two squares. */
  ep: number | null;
  halfmove: number;
  fullmove: number;
};
export type Move = { from: number; to: number; promotion?: PieceType; castle?: "k" | "q" };
export type Outcome =
  | { over: false }
  | {
      over: true;
      winner: Color | null;
      reason: "checkmate" | "stalemate" | "insufficient" | "fiftyMove" | "repetition";
    };

export const CLASSIC_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const FILES = "abcdefgh";
export const fileOf = (sq: number) => sq & 7;
export const rankOf = (sq: number) => sq >> 3;
export const squareName = (sq: number) => FILES[fileOf(sq)] + (rankOf(sq) + 1);
export const parseSquare = (name: string) => {
  const f = FILES.indexOf(name[0]);
  const r = Number(name[1]) - 1;
  return f < 0 || !(r >= 0 && r < 8) || name.length !== 2 ? -1 : r * 8 + f;
};
const opposite = (c: Color): Color => (c === "w" ? "b" : "w");
const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// --- FEN ----------------------------------------------------------------------

export function parseFen(fen: string): Position {
  const [placement, turn, castlingText, epText, half, full] = fen.trim().split(/\s+/);
  const board: (Piece | null)[] = Array(64).fill(null);
  const rows = placement.split("/");
  if (rows.length !== 8) throw new Error("Bad FEN");
  rows.forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        const color: Color = ch === ch.toUpperCase() ? "w" : "b";
        board[(7 - i) * 8 + f] = { color, type: ch.toLowerCase() as PieceType };
        f++;
      }
    }
  });
  const pos: Position = {
    board,
    turn: turn === "b" ? "b" : "w",
    castling: { w: [], b: [] },
    ep: epText && epText !== "-" ? parseSquare(epText) : null,
    halfmove: Number(half ?? 0),
    fullmove: Number(full ?? 1),
  };
  for (const ch of castlingText === "-" ? "" : castlingText ?? "") {
    const color: Color = ch === ch.toUpperCase() ? "w" : "b";
    const back = color === "w" ? 0 : 7;
    const king = kingFile(pos, color);
    const lower = ch.toLowerCase();
    let file = -1;
    if (lower === "k" || lower === "q") {
      // Outermost rook on that side of the king.
      const files = lower === "k" ? [7, 6, 5, 4, 3, 2, 1] : [0, 1, 2, 3, 4, 5, 6];
      file = files.find((f) => (lower === "k" ? f > king : f < king) && isRook(pos, at(f, back), color)) ?? -1;
    } else file = FILES.indexOf(lower);
    if (file >= 0 && !pos.castling[color].includes(file)) pos.castling[color].push(file);
  }
  return pos;
}

const isRook = (pos: Position, sq: number, color: Color) =>
  pos.board[sq]?.type === "r" && pos.board[sq]?.color === color;

function kingFile(pos: Position, color: Color) {
  const back = color === "w" ? 0 : 7;
  for (let f = 0; f < 8; f++) {
    const p = pos.board[at(f, back)];
    if (p?.type === "k" && p.color === color) return f;
  }
  return -1;
}

function placementFen(pos: Position) {
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.board[r * 8 + f];
      if (!p) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += p.color === "w" ? p.type.toUpperCase() : p.type;
      }
    }
    rows.push(row + (empty || ""));
  }
  return rows.join("/");
}

/** FEN with castling rights as rook files ("HAha"), which works for both variants. */
export function toFen(pos: Position) {
  const castle =
    [...pos.castling.w].sort((a, b) => b - a).map((f) => FILES[f].toUpperCase()).join("") +
      [...pos.castling.b].sort((a, b) => b - a).map((f) => FILES[f]).join("") || "-";
  const ep = pos.ep === null ? "-" : squareName(pos.ep);
  return `${placementFen(pos)} ${pos.turn} ${castle} ${ep} ${pos.halfmove} ${pos.fullmove}`;
}

/** What makes two positions "the same" for threefold repetition. */
export function repetitionKey(pos: Position) {
  const ep = pos.ep !== null && legalMoves(pos).some((m) => m.to === pos.ep && pos.board[m.from]?.type === "p");
  return toFen({ ...pos, ep: ep ? pos.ep : null, halfmove: 0, fullmove: 1 }).split(" ").slice(0, 4).join(" ");
}

// --- Attacks --------------------------------------------------------------------

export function attacked(board: (Piece | null)[], sq: number, by: Color) {
  const f = fileOf(sq);
  const r = rankOf(sq);
  const has = (s: number, types: PieceType[]) => s >= 0 && board[s]?.color === by && types.includes(board[s]!.type);

  const pr = by === "w" ? r - 1 : r + 1;
  if (has(at(f - 1, pr), ["p"]) || has(at(f + 1, pr), ["p"])) return true;
  if (KNIGHT.some(([df, dr]) => has(at(f + df, r + dr), ["n"]))) return true;
  if (KING.some(([df, dr]) => has(at(f + df, r + dr), ["k"]))) return true;
  const slide = (dirs: number[][], types: PieceType[]) =>
    dirs.some(([df, dr]) => {
      for (let i = 1; ; i++) {
        const s = at(f + df * i, r + dr * i);
        if (s < 0) return false;
        if (board[s]) return has(s, types);
      }
    });
  return slide(ROOK_DIRS, ["r", "q"]) || slide(BISHOP_DIRS, ["b", "q"]);
}

export function kingSquare(board: (Piece | null)[], color: Color) {
  return board.findIndex((p) => p?.type === "k" && p.color === color);
}

export const inCheck = (pos: Position) => attacked(pos.board, kingSquare(pos.board, pos.turn), opposite(pos.turn));

// --- Moves --------------------------------------------------------------------

function pseudoMoves(pos: Position): Move[] {
  const moves: Move[] = [];
  const us = pos.turn;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p || p.color !== us) continue;
    const f = fileOf(sq);
    const r = rankOf(sq);
    const add = (to: number) => {
      if (p.type === "p" && (rankOf(to) === 7 || rankOf(to) === 0)) {
        for (const promotion of ["q", "r", "b", "n"] as const) moves.push({ from: sq, to, promotion });
      } else moves.push({ from: sq, to });
    };
    if (p.type === "p") {
      const dir = us === "w" ? 1 : -1;
      const one = at(f, r + dir);
      if (one >= 0 && !pos.board[one]) {
        add(one);
        const two = at(f, r + 2 * dir);
        if ((us === "w" ? r === 1 : r === 6) && !pos.board[two]) add(two);
      }
      for (const df of [-1, 1]) {
        const t = at(f + df, r + dir);
        if (t >= 0 && ((pos.board[t] && pos.board[t]!.color !== us) || t === pos.ep)) add(t);
      }
    } else if (p.type === "n" || p.type === "k") {
      for (const [df, dr] of p.type === "n" ? KNIGHT : KING) {
        const t = at(f + df, r + dr);
        if (t >= 0 && pos.board[t]?.color !== us) add(t);
      }
    } else {
      const dirs = p.type === "r" ? ROOK_DIRS : p.type === "b" ? BISHOP_DIRS : [...ROOK_DIRS, ...BISHOP_DIRS];
      for (const [df, dr] of dirs) {
        for (let i = 1; ; i++) {
          const t = at(f + df * i, r + dr * i);
          if (t < 0 || pos.board[t]?.color === us) break;
          add(t);
          if (pos.board[t]) break;
        }
      }
    }
  }
  return moves;
}

function castlingMoves(pos: Position): Move[] {
  const us = pos.turn;
  const back = us === "w" ? 0 : 7;
  const kf = kingFile(pos, us);
  if (kf < 0 || inCheck(pos)) return [];
  const moves: Move[] = [];
  for (const rf of pos.castling[us]) {
    if (!isRook(pos, at(rf, back), us)) continue;
    const side = rf > kf ? "k" : "q";
    const kDest = side === "k" ? 6 : 2;
    const rDest = side === "k" ? 5 : 3;
    // Every square either piece crosses must be empty, apart from the two of them.
    const lo = Math.min(kf, kDest, rf, rDest);
    const hi = Math.max(kf, kDest, rf, rDest);
    let clear = true;
    for (let f = lo; f <= hi; f++) {
      if (f !== kf && f !== rf && pos.board[at(f, back)]) clear = false;
    }
    if (!clear) continue;
    // The king may not pass through or land on an attacked square.
    const board = [...pos.board];
    board[at(kf, back)] = null;
    board[at(rf, back)] = null;
    let safe = true;
    for (let f = Math.min(kf, kDest); f <= Math.max(kf, kDest); f++) {
      if (attacked(board, at(f, back), opposite(us))) safe = false;
    }
    if (!safe) continue;
    const move: Move = { from: at(kf, back), to: at(rf, back), castle: side };
    if (!inCheckAfter(pos, move)) moves.push(move);
  }
  return moves;
}

function inCheckAfter(pos: Position, move: Move) {
  const next = makeMove(pos, move);
  return attacked(next.board, kingSquare(next.board, pos.turn), next.turn);
}

export function legalMoves(pos: Position): Move[] {
  return [...pseudoMoves(pos).filter((m) => !inCheckAfter(pos, m)), ...castlingMoves(pos)];
}

/** Where the king ends up: for castling, its g- or c-file square, not the rook's. */
export function kingTarget(move: Move) {
  if (!move.castle) return move.to;
  return (rankOf(move.from) << 3) + (move.castle === "k" ? 6 : 2);
}

/** Plays a move, assumed legal, and returns the new position. */
export function makeMove(pos: Position, move: Move): Position {
  const board = [...pos.board];
  const us = pos.turn;
  const them = opposite(us);
  const piece = board[move.from]!;
  const castling = { w: [...pos.castling.w], b: [...pos.castling.b] };
  const back = us === "w" ? 0 : 7;
  let ep: number | null = null;
  let capture = !!board[move.to] && board[move.to]!.color === them;

  if (move.castle) {
    const kDest = at(move.castle === "k" ? 6 : 2, back);
    const rDest = at(move.castle === "k" ? 5 : 3, back);
    const rook = board[move.to];
    board[move.from] = null;
    board[move.to] = null;
    board[kDest] = piece;
    board[rDest] = rook;
    castling[us] = [];
  } else {
    if (piece.type === "p" && move.to === pos.ep) {
      board[move.to + (us === "w" ? -8 : 8)] = null;
      capture = true;
    }
    board[move.to] = move.promotion ? { color: us, type: move.promotion } : piece;
    board[move.from] = null;
    if (piece.type === "p" && Math.abs(move.to - move.from) === 16) ep = (move.from + move.to) / 2;
    if (piece.type === "k") castling[us] = [];
    if (piece.type === "r" && rankOf(move.from) === back) {
      castling[us] = castling[us].filter((f) => f !== fileOf(move.from));
    }
  }
  // Capturing a rook on its home square takes away that castling right.
  const theirBack = them === "w" ? 0 : 7;
  if (rankOf(move.to) === theirBack && !move.castle) {
    castling[them] = castling[them].filter((f) => f !== fileOf(move.to));
  }

  return {
    board,
    turn: them,
    castling,
    ep,
    halfmove: piece.type === "p" || capture ? 0 : pos.halfmove + 1,
    fullmove: pos.fullmove + (us === "b" ? 1 : 0),
  };
}

/** Finds the legal move a player meant: castling can be given as the king's target or the rook's square. */
export function findMove(pos: Position, from: number, to: number, promotion?: PieceType) {
  const legal = legalMoves(pos).filter((m) => m.from === from);
  const castle = legal.find((m) => m.castle && (m.to === to || kingTarget(m) === to));
  const normal = legal.find((m) => !m.castle && m.to === to && (m.promotion ?? null) === (promotion ?? null));
  // A king moving one square next to a rook is a normal move, not castling.
  return normal ?? castle ?? null;
}

// --- Notation -----------------------------------------------------------------

const LETTER: Record<PieceType, string> = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };

/** Standard algebraic notation, like "Nf3", "exd5", "O-O" or "e8=Q#". */
export function san(pos: Position, move: Move) {
  let text: string;
  if (move.castle) text = move.castle === "k" ? "O-O" : "O-O-O";
  else {
    const piece = pos.board[move.from]!;
    const capture = !!pos.board[move.to] || (piece.type === "p" && move.to === pos.ep);
    if (piece.type === "p") {
      text = (capture ? FILES[fileOf(move.from)] + "x" : "") + squareName(move.to);
      if (move.promotion) text += "=" + LETTER[move.promotion];
    } else {
      const rivals = legalMoves(pos).filter(
        (m) => !m.castle && m.to === move.to && m.from !== move.from && pos.board[m.from]?.type === piece.type,
      );
      let hint = "";
      if (rivals.length) {
        if (rivals.every((m) => fileOf(m.from) !== fileOf(move.from))) hint = FILES[fileOf(move.from)];
        else if (rivals.every((m) => rankOf(m.from) !== rankOf(move.from))) hint = String(rankOf(move.from) + 1);
        else hint = squareName(move.from);
      }
      text = LETTER[piece.type] + hint + (capture ? "x" : "") + squareName(move.to);
    }
  }
  const next = makeMove(pos, move);
  if (inCheck(next)) text += legalMoves(next).length ? "+" : "#";
  return text;
}

export function uci(move: Move) {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? "");
}

export function parseUci(pos: Position, text: string) {
  const from = parseSquare(text.slice(0, 2));
  const to = parseSquare(text.slice(2, 4));
  return findMove(pos, from, to, (text[4] as PieceType) || undefined);
}

// --- Game end -----------------------------------------------------------------

/** True when neither side could ever checkmate. */
export function insufficientMaterial(board: (Piece | null)[]) {
  const pieces = board.flatMap((p, sq) => (p && p.type !== "k" ? [{ ...p, sq }] : []));
  if (pieces.some((p) => p.type === "p" || p.type === "r" || p.type === "q")) return false;
  if (pieces.length <= 1) return true;
  // Only bishops, all on the same color squares.
  return pieces.every((p) => p.type === "b") && new Set(pieces.map((p) => (fileOf(p.sq) + rankOf(p.sq)) % 2)).size === 1;
}

/** Whether `color` has enough material to ever checkmate (for losing on time). */
export function canMate(board: (Piece | null)[], color: Color) {
  const own = board.filter((p) => p && p.color === color && p.type !== "k");
  if (own.some((p) => p!.type === "p" || p!.type === "r" || p!.type === "q")) return true;
  return own.length >= 2;
}

/** How the game stands after a move. `keys` are the repetition keys of every position so far. */
export function outcome(pos: Position, keys: string[]): Outcome {
  if (legalMoves(pos).length === 0) {
    return inCheck(pos)
      ? { over: true, winner: opposite(pos.turn), reason: "checkmate" }
      : { over: true, winner: null, reason: "stalemate" };
  }
  if (insufficientMaterial(pos.board)) return { over: true, winner: null, reason: "insufficient" };
  if (pos.halfmove >= 100) return { over: true, winner: null, reason: "fiftyMove" };
  const key = keys[keys.length - 1];
  if (keys.filter((k) => k === key).length >= 3) return { over: true, winner: null, reason: "repetition" };
  return { over: false };
}

// --- Fischer Random -------------------------------------------------------------

/** A random Fischer Random start: bishops on opposite colors, king between the rooks. */
export function randomFischerStart(random: () => number = Math.random) {
  const rank: (PieceType | null)[] = Array(8).fill(null);
  const pick = (files: number[]) => files[Math.floor(random() * files.length)];
  const empty = () => rank.flatMap((p, f) => (p ? [] : [f]));
  rank[pick([0, 2, 4, 6])] = "b";
  rank[pick([1, 3, 5, 7])] = "b";
  rank[pick(empty())] = "q";
  rank[pick(empty())] = "n";
  rank[pick(empty())] = "n";
  const [a, k, h] = empty();
  rank[a] = "r";
  rank[k] = "k";
  rank[h] = "r";
  const back = rank.join("");
  const fen = `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w KQkq - 0 1`;
  return toFen(parseFen(fen));
}
