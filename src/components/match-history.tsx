"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { EquationCells } from "@/components/eq-guess/equation-cells";
import { MiniBoard } from "@/components/chess/board";
import { END_TEXT } from "@/components/chess/room";
import { clockText, variantByKey } from "@/components/chess/variants";
import { BowlingBall } from "@/components/reality/bowling-art";
import { REALITY_GAMES } from "@/components/reality/games";
import { PixelSprite } from "@/components/reality/sprites";
import { TileRow } from "@/components/word-guess/tiles";
import { MAX_GUESSES, dayIndex } from "../../convex/lib/wordGuess";
import { api } from "../../convex/_generated/api";

type Match = FunctionReturnType<typeof api.history.mine>["page"][number];
type Result = Match["result"];
type Detail = NonNullable<Match["detail"]>;
type EqDetail = Extract<Detail, { kind: "eqGuessHistory" }>;
type ChessDetail = Extract<Detail, { kind: "chessHistory" }>;
type RealityDetail = Extract<Detail, { kind: "realityHistory" }>;
type WordDetail = Extract<Detail, { kind: "wordGuessHistory" }>;

const resultStyle: Record<Result, { word: string; color: string; ink: string }> = {
  win: { word: "Won", color: "var(--eq-green)", ink: "#fff" },
  draw: { word: "Draw", color: "var(--eq-yellow)", ink: "#1d1b3f" },
  loss: { word: "Lost", color: "var(--eq-red)", ink: "#fff" },
  played: { word: "Played", color: "var(--word-miss)", ink: "#fff" },
};

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : word.endsWith("ch") ? "es" : "s"}`;

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const steps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 4.35],
  ["month", 12],
  ["year", Infinity],
];

/** "3 minutes ago", "yesterday", "last week"... */
function ago(time: number) {
  let value = (time - Date.now()) / 1000;
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return relative.format(Math.round(value), unit);
    value /= size;
  }
  return "";
}

function Totals() {
  const totals = useQuery(api.history.totals);
  const played = totals ? totals.win + totals.draw + totals.loss : 0;
  const tiles: { result: Exclude<Result, "played">; label: string }[] = [
    { result: "win", label: "Wins" },
    { result: "draw", label: "Draws" },
    { result: "loss", label: "Losses" },
  ];

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-3 gap-2 sm:max-w-md sm:gap-3">
        {tiles.map(({ result, label }, i) => (
          <li
            key={result}
            className="anim-drop flex aspect-square flex-col items-center justify-center rounded-2xl shadow-[inset_0_-5px_0_rgb(0_0_0/0.2)]"
            style={{ background: resultStyle[result].color, color: resultStyle[result].ink, ...delay(150 + i * 90) }}
          >
            <span className="text-4xl font-extrabold tabular-nums sm:text-5xl">{totals ? totals[result] : "–"}</span>
            <span className="text-sm font-semibold">{label}</span>
          </li>
        ))}
      </ul>
      {played > 0 && totals ? (
        <p className="text-sm text-muted-foreground">
          {plural(played, "match")} played, {Math.round((totals.win / played) * 100)}% won.
        </p>
      ) : null}
    </div>
  );
}

/** One line on how an Equation Guess match ended, from the player's side. */
function eqGuessStory(result: Result, d: EqDetail) {
  const story =
    d.endReason === "noShow"
      ? "Neither of you locked in an equation."
      : d.endReason === "forfeit"
        ? result === "win"
          ? `${d.opponentName} didn't lock in an equation.`
          : "You didn't lock in an equation in time."
        : result === "win"
          ? `You cracked it in ${plural(d.rounds, "round")}.`
          : `${d.opponentName} cracked yours in ${plural(d.rounds, "round")}.`;
  return d.attempts > 1 ? `${story} Replayed ${plural(d.attempts - 1, "time")} after a tie.` : story;
}

function MatchCard({ match, index }: { match: Match; index: number }) {
  const d = match.detail;
  const style =
    d?.kind === "realityHistory" && d.newBest && match.result === "played"
      ? { ...resultStyle.win, word: "New best" }
      : resultStyle[match.result];

  return (
    <li
      className="anim-rise flex overflow-hidden rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]"
      style={delay(Math.min(index, 8) * 50)}
    >
      <span aria-hidden className="w-2 shrink-0" style={{ background: style.color }} />
      <div className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className="rounded-md px-2 py-0.5 text-sm font-bold"
            style={{ background: style.color, color: style.ink }}
          >
            {style.word}
          </span>
          <span className="font-bold">
            {match.game.name}
            {d && "opponentName" in d ? (
              <>
                <span className="font-normal text-muted-foreground"> vs </span>
                {d.opponentName}
              </>
            ) : null}
          </span>
          <time
            className="ml-auto text-sm text-muted-foreground"
            dateTime={new Date(match.playedAt).toISOString()}
            title={new Date(match.playedAt).toLocaleString()}
          >
            {ago(match.playedAt)}
          </time>
        </div>
        {d?.kind === "eqGuessHistory" ? (
          <>
            <p className="text-muted-foreground">{eqGuessStory(match.result, d)}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Secret label="Your equation" value={d.yourSecret} />
              <Secret label={`${d.opponentName}'s equation`} value={d.theirSecret} />
            </div>
          </>
        ) : d?.kind === "chessHistory" ? (
          <ChessSummary result={match.result} d={d} />
        ) : d?.kind === "wordGuessHistory" ? (
          <WordSummary d={d} />
        ) : d?.kind === "realityHistory" ? (
          <RealitySummary d={d} />
        ) : d?.kind === "werewolfHistory" ? (
          <p className="text-muted-foreground wrap-anywhere">
            {d.role} · {plural(d.nights, "night")} · Wolf pack · {d.wolves.join(", ")}
          </p>
        ) : d?.kind === "gemGuildHistory" ? (
          <p className="text-muted-foreground">
            {d.points} points · {plural(d.cardCount, "card")} · {plural(d.rounds, "round")}
          </p>
        ) : d?.kind === "hotelHistory" ? (
          <p className="text-muted-foreground">
            {d.role} in room {d.room} · {plural(d.days, "night")} · {d.murderer} was the murderer.
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** One line on how a chess game ended, and the final position. */
function ChessSummary({ result, d }: { result: Result; d: ChessDetail }) {
  const side = d.color === "w" ? "White" : "Black";
  const how = END_TEXT[d.endReason];
  const story =
    result === "draw"
      ? `Drawn ${how}.`
      : result === "win"
        ? `You won ${how}.`
        : `${d.opponentName} won ${how}.`;
  return (
    <div className="flex items-center gap-4">
      <MiniBoard fen={d.finalFen} label="Final position" className="w-24 shrink-0 sm:w-28" />
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">{story}</p>
        <p className="text-sm text-muted-foreground">
          {variantByKey(d.variant).name} · {clockText(d)} · You played {side} · {plural(Math.ceil(d.moves / 2), "move")}
        </p>
      </div>
    </div>
  );
}

/** The clue grid and the answer of a Word Guess game. */
function WordSummary({ d }: { d: WordDetail }) {
  const which = d.mode === "daily" && d.day ? `Daily #${dayIndex(d.day) + 1}` : "Practice";
  return (
    <div className="flex items-center gap-4">
      <ol aria-label="Clues" className="flex shrink-0 flex-col gap-0.5">
        {d.marks.map((marks, i) => (
          <TileRow key={i} word={d.guesses[i]} marks={marks} size="sm" />
        ))}
      </ol>
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">
          {d.won ? `Solved in ${d.guesses.length}/${MAX_GUESSES}` : "Out of guesses"}. The word was{" "}
          <strong className="tracking-wider text-foreground uppercase">{d.answer}</strong>.
        </p>
        <p className="text-sm text-muted-foreground">
          {which}
          {d.hard ? " · Hard mode" : ""}
        </p>
      </div>
    </div>
  );
}

/** The score of a Reality run, and how it was played. */
function RealitySummary({ d }: { d: RealityDetail }) {
  const seconds = Math.round(d.durationMs / 1000);
  const time = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return (
    <div className="flex items-center gap-4">
      {d.game === "bowling" ? (
        <BowlingBall color="teal" className="w-14 shrink-0" />
      ) : (
        <PixelSprite name="stand" className="w-14 shrink-0" />
      )}
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">
          Scored <strong className="text-foreground tabular-nums">{d.score}</strong> in {REALITY_GAMES[d.game].name}
          {d.rivals.length > 0 ? `, against ${d.rivals.map((r) => `${r.name} (${r.score})`).join(", ")}` : ""}.
        </p>
        <p className="text-sm text-muted-foreground">
          {d.jumps !== null ? plural(d.jumps, "jump") : `${plural(d.strikes ?? 0, "strike")}, ${plural(d.spares ?? 0, "spare")}`} · {time} · {d.byPhone ? "With a phone" : "With the keyboard"}
          {d.newBest && d.rivals.length > 0 ? " · New best" : ""}
        </p>
      </div>
    </div>
  );
}

function Secret({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {value ? (
        <EquationCells value={value} size="sm" label={`${label}: ${value}`} />
      ) : (
        <span className="text-sm text-muted-foreground">Never locked in.</span>
      )}
    </div>
  );
}

export function MatchHistory() {
  const { results, status, loadMore } = usePaginatedQuery(api.history.mine, {}, { initialNumItems: 15 });

  return (
    <div className="flex flex-col gap-10">
      <Totals />
      {status === "LoadingFirstPage" ? (
        <div className="min-h-48" aria-busy="true" />
      ) : results.length === 0 ? (
        <div className="anim-rise flex flex-col items-start gap-4 rounded-2xl border-2 border-dashed px-6 py-10">
          <p className="text-xl font-bold">No matches yet.</p>
          <p className="text-muted-foreground">Finish a game and it shows up here.</p>
          <Link href="/" className={buttonVariants({ size: "lg" })}>
            Pick a game
          </Link>
        </div>
      ) : (
        <section aria-label="Matches" className="flex flex-col gap-3">
          <ol className="flex flex-col gap-3">
            {results.map((match, i) => (
              <MatchCard key={match.id} match={match} index={i} />
            ))}
          </ol>
          {status === "CanLoadMore" || status === "LoadingMore" ? (
            <Button
              variant="outline"
              size="lg"
              className="self-start"
              disabled={status === "LoadingMore"}
              onClick={() => loadMore(15)}
            >
              {status === "LoadingMore" ? "Loading…" : "Show older matches"}
            </Button>
          ) : null}
        </section>
      )}
    </div>
  );
}
