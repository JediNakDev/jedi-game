"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { OptimisticUpdate } from "convex/browser";
import { Flag, Handshake } from "lucide-react";
import {
  makeMove,
  parseFen,
  parseUci,
  san,
  toFen,
  type Color,
  type PieceType,
} from "../../../convex/lib/chess";
import { api } from "../../../convex/_generated/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Confetti } from "@/components/confetti";
import { WaitingRoom } from "@/components/waiting-room";
import { errorText } from "@/lib/errors";
import { play, type Sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { Board } from "./board";
import { ClockFace, useClocks } from "./clock";
import { PieceSvg } from "./pieces";
import { clockSentence, clockText, variantByKey, type ClockSetting, type VariantKey } from "./variants";

export type ChessGame = NonNullable<FunctionReturnType<typeof api.chess.get>>;
type EndReason = NonNullable<ChessGame["result"]>["reason"];

const colorName = (c: Color) => (c === "w" ? "White" : "Black");
const other = (c: Color): Color => (c === "w" ? "b" : "w");

export const END_TEXT: Record<EndReason, string> = {
  checkmate: "by checkmate",
  resign: "by resignation",
  timeout: "on time",
  stalemate: "by stalemate",
  insufficient: "with too little material to mate",
  fiftyMove: "by the fifty-move rule",
  repetition: "by threefold repetition",
  agreement: "by agreement",
};

function moveSound(text: string): Sound {
  if (text.endsWith("+") || text.endsWith("#")) return "check";
  if (text.startsWith("O-O")) return "castle";
  if (text.includes("x")) return "capture";
  return "move";
}

/** Plays sounds as the game moves on. Nothing plays for the state the page loads with. */
function useChessSounds(game: ChessGame | null) {
  const seen = useRef<ChessGame | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = game;
    if (!game || !before || before.code !== game.code) return;
    if (!before.guest && game.guest) play("join");
    if (before.phase === "waiting" && game.phase === "playing") play("start");
    if (game.moves.length > before.moves.length) play(moveSound(game.moves.at(-1)!.san));
    if (before.drawOffer !== "opponent" && game.drawOffer === "opponent") play("submit");
    if (before.phase !== "finished" && game.phase === "finished" && game.result) {
      const { winner } = game.result;
      play(winner === null ? "draw" : game.you === null ? "win" : winner === game.you ? "win" : "lose", 0.25);
    }
  }, [game]);
}

// --- Material -------------------------------------------------------------------

const START_COUNT: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ORDER: PieceType[] = ["q", "r", "b", "n", "p"];

/** Pieces of each color no longer on the board, and the material balance (white minus black). */
function material(fen: string) {
  const board = parseFen(fen).board;
  const count = (c: Color, t: PieceType) => board.filter((p) => p?.color === c && p.type === t).length;
  const lost = (c: Color) => ORDER.flatMap((t) => Array(Math.max(0, START_COUNT[t] - count(c, t))).fill(t) as PieceType[]);
  const score = (c: Color) => board.reduce((s, p) => s + (p?.color === c ? VALUE[p.type] : 0), 0);
  return { lost: { w: lost("w"), b: lost("b") }, balance: score("w") - score("b") };
}

// --- Room -----------------------------------------------------------------------

export function ChessRoom({
  game,
  onLeave,
  onCreateRoom,
}: {
  game: ChessGame | null;
  onLeave: () => void;
  onCreateRoom: (variant: VariantKey, clock: ClockSetting) => void;
}) {
  useChessSounds(game);

  if (game === null) {
    return (
      <div className="flex max-w-prose flex-col items-start gap-3">
        <h2 className="text-3xl font-extrabold tracking-[-0.03em]">No game with that code.</h2>
        <p className="text-lg text-muted-foreground">Check the code, or set up a new game.</p>
        <Button variant="outline" size="lg" onClick={onLeave}>
          Back to chess
        </Button>
      </div>
    );
  }

  return (
    <div key={game.phase === "waiting" ? "waiting" : "board"} className="anim-rise">
      {game.phase === "waiting" ? (
        <ChessWaitingRoom game={game} />
      ) : (
        <Match game={game} onLeave={onLeave} onCreateRoom={onCreateRoom} />
      )}
    </div>
  );
}

function ChessWaitingRoom({ game }: { game: ChessGame }) {
  const join = useMutation(api.chess.join);
  const start = useMutation(api.chess.start);
  return (
    <WaitingRoom
      game={game}
      onJoin={() => join({ code: game.code })}
      onStart={() => start({ code: game.code })}
      details={`${variantByKey(game.variant).name} chess, ${clockSentence(game).toLowerCase()}`}
      startHint="Colors are picked at random when you start."
    />
  );
}

function PlayerStrip({
  name,
  color,
  ms,
  active,
  captured,
  advantage,
}: {
  name: string;
  color: Color;
  ms: number;
  active: boolean;
  /** Opponent pieces this player has taken. */
  captured: PieceType[];
  advantage: number;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      <span
        aria-hidden
        className={cn(
          "size-4 shrink-0 rounded-full shadow-[0_0_0_2px_var(--border)]",
          color === "w" ? "bg-[#fbfbff]" : "bg-[#2a2850]",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate font-bold", active && "text-foreground")}>{name}</span>
        <span className="flex h-5 items-center" aria-label={`${captured.length} pieces captured`}>
          {captured.map((type, i) => (
            <PieceSvg key={i} color={other(color)} type={type} className="-mr-1.5 size-5 first:ml-0" />
          ))}
          {advantage > 0 ? <span className="ml-2.5 text-xs font-bold text-muted-foreground">+{advantage}</span> : null}
        </span>
      </div>
      <ClockFace ms={ms} active={active} label={`${name}'s clock`} />
    </div>
  );
}

function MoveList({ moves }: { moves: ChessGame["moves"] }) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [moves.length]);
  const rows = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => moves.slice(i * 2, i * 2 + 2));

  return (
    <ol
      ref={listRef}
      aria-label="Moves"
      className="grid max-h-40 grid-cols-[2.5rem_1fr_1fr] content-start overflow-y-auto rounded-xl bg-card text-[0.9375rem] shadow-[inset_0_0_0_1px_var(--border)] lg:max-h-80"
    >
      {rows.length === 0 ? (
        <li className="col-span-3 px-3 py-2.5 text-muted-foreground">No moves yet. White starts.</li>
      ) : (
        rows.map((pair, i) => (
          <li key={i} className="contents">
            <span className="px-3 py-1.5 text-muted-foreground tabular-nums">{i + 1}.</span>
            {pair.map((m, j) => (
              <span
                key={j}
                className={cn(
                  "px-2 py-1.5 font-semibold",
                  i * 2 + j === moves.length - 1 && "rounded-md bg-(--board-last) text-foreground",
                )}
              >
                {m.san}
              </span>
            ))}
          </li>
        ))
      )}
    </ol>
  );
}

/** Shows a move right away; the server's answer replaces it a moment later. */
const showMove: OptimisticUpdate<FunctionArgs<typeof api.chess.move>> = (store, args) => {
  const current = store.getQuery(api.chess.get, { code: args.code });
  if (!current?.fen || current.phase !== "playing") return;
  const pos = parseFen(current.fen);
  const found = parseUci(pos, args.uci);
  if (!found) return;
  const now = Date.now();
  const clock = pos.turn === "w" ? "whiteMs" : "blackMs";
  const started = Math.min(now, current.turnStartedAt ?? now);
  store.setQuery(api.chess.get, { code: args.code }, {
    ...current,
    fen: toFen(makeMove(pos, found)),
    moves: [...current.moves, { san: san(pos, found), from: found.from, to: found.to }],
    [clock]: Math.max(0, current[clock] - (now - started) + current.incrementMs),
    turnStartedAt: now,
    drawOffer: null,
  });
};

function Match({
  game,
  onLeave,
  onCreateRoom,
}: {
  game: ChessGame;
  onLeave: () => void;
  onCreateRoom: (variant: VariantKey, clock: ClockSetting) => void;
}) {
  const move = useMutation(api.chess.move).withOptimisticUpdate(showMove);
  const resign = useMutation(api.chess.resign);
  const offerDraw = useMutation(api.chess.offerDraw).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.chess.get, { code: args.code });
    if (current && current.drawOffer === null) store.setQuery(api.chess.get, { code: args.code }, { ...current, drawOffer: "you" });
  });
  const answerDraw = useMutation(api.chess.answerDraw);
  const [error, setError] = useState<string | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);

  const fen = game.fen!;
  const turn = fen.split(" ")[1] as Color;
  const playing = game.phase === "playing";
  const bottom = game.you ?? "w";
  const top = other(bottom);
  const clocks = useClocks({
    running: playing ? turn : null,
    ply: game.moves.length,
    whiteMs: game.whiteMs,
    blackMs: game.blackMs,
    turnStartedAt: game.turnStartedAt,
    you: game.you,
  });
  const { lost, balance } = material(fen);
  const names = { w: game.white?.name ?? "White", b: game.black?.name ?? "Black" };
  const last = game.moves.at(-1) ?? null;

  const act = (action: Promise<unknown>) => {
    setError(null);
    action.catch((e) => {
      setError(errorText(e));
      play("error");
    });
  };

  const strip = (color: Color) => (
    <PlayerStrip
      name={`${names[color]}${game.you === color ? " (you)" : ""}`}
      color={color}
      ms={clocks[color]}
      active={playing && turn === color}
      captured={lost[other(color)]}
      advantage={color === "w" ? balance : -balance}
    />
  );

  const status = !playing
    ? null
    : game.you === null
      ? `${colorName(turn)} to move`
      : turn === game.you
        ? "Your move"
        : `Waiting for ${names[turn]}`;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
      <div className="mx-auto w-full max-w-[min(40rem,calc(100dvh-20rem))] min-w-[min(100%,18rem)] lg:mx-0">
        {strip(top)}
        <Board
          fen={fen}
          orientation={bottom}
          movable={playing ? game.you : null}
          lastMove={last}
          ply={game.moves.length}
          onMove={(text) => act(move({ code: game.code, uci: text }))}
        />
        {strip(bottom)}
      </div>

      <aside className="flex min-w-0 flex-1 flex-col gap-4 lg:max-w-sm">
        <p className="text-sm text-muted-foreground">
          {variantByKey(game.variant).name} · {clockText(game)}
          {game.you === null ? " · Watching" : ""}
        </p>

        {game.result ? (
          <Result game={game} names={names} />
        ) : status ? (
          <p key={status} className={cn("anim-rise text-2xl font-extrabold tracking-tight", status === "Your move" && "text-(--eq-green)")}>
            {status}
          </p>
        ) : null}

        {playing && game.drawOffer === "opponent" ? (
          <div className="anim-pop flex flex-col gap-3 rounded-xl bg-(--eq-yellow)/20 p-4 shadow-[inset_0_0_0_1px_var(--eq-yellow)]">
            <p className="font-semibold">{names[other(bottom)]} offers a draw.</p>
            <div className="flex gap-2">
              <Button onClick={() => act(answerDraw({ code: game.code, accept: true }))}>Accept draw</Button>
              <Button variant="outline" onClick={() => act(answerDraw({ code: game.code, accept: false }))}>
                Decline
              </Button>
            </div>
          </div>
        ) : null}

        <MoveList moves={game.moves} />

        {playing && game.you !== null ? (
          confirmResign ? (
            <div className="anim-pop flex flex-wrap items-center gap-2">
              <span className="mr-1 font-semibold">Resign this game?</span>
              <Button
                variant="destructive"
                onClick={() => {
                  setConfirmResign(false);
                  act(resign({ code: game.code }));
                }}
              >
                Yes, resign
              </Button>
              <Button variant="outline" onClick={() => setConfirmResign(false)}>
                Keep playing
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={game.drawOffer === "you"}
                onClick={() => act(offerDraw({ code: game.code }))}
              >
                <Handshake />
                {game.drawOffer === "you" ? "Draw offered" : game.drawOffer === "opponent" ? "Accept draw" : "Offer draw"}
              </Button>
              <Button variant="outline" onClick={() => setConfirmResign(true)}>
                <Flag />
                Resign
              </Button>
            </div>
          )
        ) : null}

        {game.phase === "finished" ? (
          <div className="flex flex-wrap gap-2">
            {game.you !== null ? (
              <Button
                size="lg"
                className="h-11 text-base"
                onClick={() => onCreateRoom(game.variant, { initialMs: game.initialMs, incrementMs: game.incrementMs })}
              >
                New room, same settings
              </Button>
            ) : null}
            <Button variant="outline" size="lg" className="h-11 text-base" onClick={onLeave}>
              Chess home
            </Button>
            <Link href="/history" className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 text-base" })}>
              Your matches
            </Link>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="anim-shake text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </aside>
    </div>
  );
}

function Result({ game, names }: { game: ChessGame; names: Record<Color, string> }): ReactNode {
  const { winner, reason } = game.result!;
  const won = winner !== null && winner === game.you;
  const title =
    winner === null
      ? "Draw."
      : game.you === null
        ? `${names[winner]} won.`
        : won
          ? "You won."
          : "You lost.";
  const who = winner === null ? "Drawn" : `${colorName(winner)} wins`;

  return (
    <div>
      {won ? <Confetti /> : null}
      <h2
        className={cn(
          "origin-left text-5xl font-extrabold tracking-[-0.035em]",
          won ? "anim-slam text-(--eq-green)" : "anim-sink",
        )}
      >
        {title}
      </h2>
      <p className="anim-rise mt-2 text-lg text-muted-foreground" style={{ "--delay": "300ms" } as CSSProperties}>
        {who} {END_TEXT[reason]}.
      </p>
    </div>
  );
}
