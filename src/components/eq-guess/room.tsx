"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { checkSecret, type Mark } from "../../../convex/lib/eqGuess";
import { Button, buttonVariants } from "@/components/ui/button";
import { play, type Sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { api } from "../../../convex/_generated/api";
import { Confetti } from "@/components/confetti";
import { Countdown } from "./countdown";
import { WaitingRoom } from "@/components/waiting-room";
import { EquationCells } from "./equation-cells";
import { EquationEntry } from "./equation-entry";
import { errorText } from "@/lib/errors";

export type Game = NonNullable<FunctionReturnType<typeof api.eqGuess.get>>;
type Row = Game["yourGuesses"][number];

const rank: Record<Mark, number> = { r: 0, y: 1, g: 2 };

/** The strongest clue each character has earned across the player's guesses. */
function bestMarks(rows: Row[]) {
  const best = new Map<string, Mark>();
  for (const row of rows) {
    if (!row.marks) continue;
    [...row.guess].forEach((char, i) => {
      const mark = row.marks![i] as Mark;
      const seen = best.get(char);
      if (!seen || rank[mark] > rank[seen]) best.set(char, mark);
    });
  }
  return best;
}

/** Seconds between each cell's flip; matches .anim-flip in globals.css. */
const FLIP_STEP = 0.11;
const markSound: Record<Mark, Sound> = { g: "markG", y: "markY", r: "markR" };

/** Plays sounds as the match moves on. Nothing plays for the state the page loads with. */
function useGameSounds(game: Game | null | undefined) {
  const seen = useRef<Game | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = game ?? null;
    if (!game || !before || before.code !== game.code) return;

    if (!before.guest && game.guest) play("join");
    if (game.phase === "setup" && (before.phase !== "setup" || before.attempt !== game.attempt)) play("start");
    if (!before.opponentLockedIn && game.opponentLockedIn) play("submit");
    if (!before.opponentReady && game.opponentReady) play("join");

    let after = 0;
    const marked = game.yourGuesses.filter((r) => r.marks);
    if (marked.length > before.yourGuesses.filter((r) => r.marks).length) {
      const marks = marked.at(-1)!.marks!;
      [...marks].forEach((m, i) => play(markSound[m as Mark], i * FLIP_STEP + 0.1));
      after = marks.length * FLIP_STEP + 0.4;
    }
    if (game.phase === "tied" && before.phase !== "tied") play("draw", after);
    if (game.phase === "finished" && before.phase !== "finished" && game.result) {
      play(game.result.outcome === "won" ? "win" : "lose", after);
    }
  }, [game]);
}

type Nav = {
  /** Back to the lobby. */
  onLeave: () => void;
  /** Makes a new room and moves into it. */
  onCreateRoom: () => void;
};

export function EqGuessRoom({ game, onLeave, onCreateRoom }: { game: Game | null } & Nav) {
  useGameSounds(game);

  if (game === null) {
    return (
      <Notice title="No game with that code.">
        Check the code, or start a new game.
        <BackButton onLeave={onLeave} />
      </Notice>
    );
  }

  const opponent = game.host.isYou ? game.guest : game.host;
  const opponentName = opponent?.name ?? "your opponent";
  // Matches played in this room. A visitor's "you" is the host.
  const matches = game.score.you + game.score.opponent + game.score.draws;
  const hostScore = game.guest?.isYou ? game.score.opponent : game.score.you;

  return (
    <div className="flex flex-col gap-8">
      {game.phase === "waiting" ? null : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg">
            <span className="font-bold">{game.host.name}</span>
            {matches > 0 ? (
              <span key={matches} className="anim-pop mx-2 inline-block rounded-lg bg-muted px-2 py-0.5 font-bold tabular-nums">
                {hostScore} – {matches - hostScore - game.score.draws}
              </span>
            ) : (
              <span className="text-muted-foreground"> vs </span>
            )}
            <span className="font-bold">{game.guest?.name}</span>
          </p>
          <div className="flex items-center gap-3">
            {game.phase === "guessing" ? <span className="text-sm font-semibold">Round {game.round}</span> : null}
            {game.phaseEndsAt !== null ? <Countdown endsAt={game.phaseEndsAt} /> : null}
          </div>
        </div>
      )}

      <div key={`${game.phase}-${game.attempt}`} className="anim-rise">
      {game.phase === "waiting" ? (
        <EqWaitingRoom game={game} />
      ) : game.role === "visitor" ? (
        <Notice title="This game has already started.">
          Create your own room and send the code to a friend.
          <BackButton onLeave={onLeave} />
        </Notice>
      ) : game.phase === "setup" ? (
        <SetupView game={game} opponentName={opponentName} />
      ) : game.phase === "guessing" ? (
        <GuessingView game={game} opponentName={opponentName} />
      ) : game.phase === "tied" ? (
        <TiedView game={game} opponentName={opponentName} />
      ) : (
        <FinishedView game={game} opponentName={opponentName} onCreateRoom={onCreateRoom} />
      )}
      </div>
    </div>
  );
}

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex max-w-prose flex-col items-start gap-3">
      <h2 className="text-3xl font-extrabold tracking-[-0.03em]">{title}</h2>
      <div className="flex flex-col items-start gap-5 text-lg text-muted-foreground">{children}</div>
    </div>
  );
}

function BackButton({ onLeave }: { onLeave: () => void }) {
  return (
    <Button variant="outline" size="lg" onClick={onLeave}>
      Back to the lobby
    </Button>
  );
}

/** Which kind of guess this room accepts, for the waiting room and guess screen. */
export function guessModeText(strict: boolean) {
  return strict ? "Guesses must be true equations." : "Guesses can be any 9 characters.";
}

function EqWaitingRoom({ game }: { game: Game }) {
  const join = useMutation(api.eqGuess.join);
  const start = useMutation(api.eqGuess.start);
  return (
    <WaitingRoom
      game={game}
      onJoin={() => join({ code: game.code })}
      onStart={() => start({ code: game.code })}
      details={<span key={String(game.strictGuesses)}>{guessModeText(game.strictGuesses)}</span>}
      startHint="When you start, you both get 5 minutes to write a secret equation."
    />
  );
}

function SetupView({ game, opponentName }: { game: Game; opponentName: string }) {
  const submitSecret = useMutation(api.eqGuess.submitSecret);

  return (
    <div className="flex flex-col gap-6">
      {game.tieReplay ? (
        <p className="max-w-prose rounded-xl bg-muted px-4 py-3 font-medium">
          New equations, same match. First to crack the other&apos;s wins.
        </p>
      ) : null}
      {game.yourSecret === null ? (
        <>
          <div>
            <h2 className="text-3xl font-extrabold tracking-[-0.03em]">Write your secret equation.</h2>
            <p className="mt-2 max-w-prose text-muted-foreground">
              It must be true and fill all 9 cells, with one = and each of + − × ÷ ^ at most once. ^ is worked out first, then × and ÷, then + and −.
              {game.opponentLockedIn ? ` ${opponentName} has locked in theirs.` : ""}
            </p>
          </div>
          <EquationEntry
            submitLabel="Lock in equation"
            check={checkSecret}
            onSubmit={(equation) =>
              submitSecret({ code: game.code, equation }).then(
                () => null,
                (e) => errorText(e),
              )
            }
          />
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <h2 className="text-3xl font-extrabold tracking-[-0.03em]">Locked in.</h2>
          <EquationCells value={game.yourSecret} label="Your secret equation" />
          <p className="waiting-dots text-muted-foreground">Waiting for {opponentName} to lock in theirs</p>
        </div>
      )}
    </div>
  );
}

function GuessRows({ rows, empty }: { rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <li key={row.round} className="anim-rise flex items-center gap-2 sm:gap-3">
          <span className="w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums">{row.round}</span>
          <div className="flex-1">
            <EquationCells value={row.guess} marks={row.marks} label={`Round ${row.round} guess`} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function GuessingView({ game, opponentName }: { game: Game; opponentName: string }) {
  const submitGuess = useMutation(api.eqGuess.submitGuess);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <section aria-labelledby="your-guesses" className="flex flex-col gap-5">
        <h2 id="your-guesses" className="text-2xl font-extrabold tracking-[-0.02em]">
          Crack {opponentName}&apos;s equation
        </h2>
        {game.strictGuesses ? <p className="-mt-3 text-sm text-muted-foreground">{guessModeText(true)}</p> : null}
        <GuessRows rows={game.yourGuesses} empty="No guesses yet. Your clues will show up here." />
        {game.youGuessedThisRound ? (
          <p className="anim-rise rounded-xl bg-muted px-4 py-3 font-medium">
            Guess sent. Clues appear when {opponentName} guesses or the time runs out.
          </p>
        ) : (
          <EquationEntry
            key={game.round}
            submitLabel={`Send round ${game.round} guess`}
            gutter={game.round}
            check={game.strictGuesses ? checkSecret : undefined}
            keyMarks={bestMarks(game.yourGuesses)}
            onSubmit={(guess) =>
              submitGuess({ code: game.code, guess }).then(
                () => null,
                (e) => errorText(e),
              )
            }
          />
        )}
      </section>

      <section aria-labelledby="their-guesses" className="flex flex-col gap-5 lg:border-l lg:pl-10">
        <div className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">Your equation</h2>
          <EquationCells value={game.yourSecret ?? ""} size="sm" label="Your secret equation" />
        </div>
        <div className="flex flex-col gap-2">
          <h2 id="their-guesses" className="text-lg font-bold">
            {opponentName}&apos;s guesses
          </h2>
          <p className="text-sm text-muted-foreground">
            {game.opponentGuessedThisRound ? (
              `${opponentName} has guessed this round.`
            ) : (
              <span className="waiting-dots">{opponentName} is still thinking</span>
            )}
          </p>
          <SmallRows rows={game.opponentGuesses} />
        </div>
      </section>
    </div>
  );
}

function SmallRows({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <ol className="flex flex-col gap-1">
      {rows.map((row) => (
        <li key={row.round} className="anim-rise">
          <EquationCells value={row.guess} marks={row.marks} size="sm" label={`Their round ${row.round} guess`} />
        </li>
      ))}
    </ol>
  );
}

/** Both equations, each above the guesses made at it. */
function Reveal({ game, opponentName }: { game: Game; opponentName: string }) {
  return (
    <div className="grid gap-8 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <h3 className="font-bold">{opponentName}&apos;s equation</h3>
        {game.opponentSecret ? (
          <EquationCells value={game.opponentSecret} size="sm" />
        ) : (
          <p className="text-sm text-muted-foreground">They never locked one in.</p>
        )}
        <SmallRows rows={game.yourGuesses} />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-bold">Your equation</h3>
        {game.yourSecret ? (
          <EquationCells value={game.yourSecret} size="sm" />
        ) : (
          <p className="text-sm text-muted-foreground">You never locked one in.</p>
        )}
        <SmallRows rows={game.opponentGuesses} />
      </div>
    </div>
  );
}

function TiedView({ game, opponentName }: { game: Game; opponentName: string }) {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h2 className="anim-slam origin-left text-5xl font-extrabold tracking-[-0.035em] text-(--eq-yellow) sm:text-6xl">
          Dead heat.
        </h2>
        <p className="anim-rise mt-3 max-w-prose text-lg text-muted-foreground" style={{ "--delay": "400ms" } as CSSProperties}>
          You both cracked it in round {game.round}, so nobody wins yet. When you&apos;re both ready, you each write a new
          equation and play again.
        </p>
      </div>
      <Reveal game={game} opponentName={opponentName} />
      <ReadyButton game={game} opponentName={opponentName} label="Ready for new equations" />
    </div>
  );
}

/** Both players press it to move on: after a tie, or to play again in the same room. */
function ReadyButton({
  game,
  opponentName,
  label,
  children,
}: {
  game: Game;
  opponentName: string;
  label: string;
  children?: ReactNode;
}) {
  const ready = useMutation(api.eqGuess.ready);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {game.youReady ? (
          <p className="h-11 content-center rounded-xl bg-muted px-4 font-medium">
            <span className="waiting-dots">Waiting for {opponentName}</span>
          </p>
        ) : (
          <Button
            size="lg"
            className="h-11 px-6 text-base"
            disabled={pending}
            onClick={async () => {
              setError(null);
              setPending(true);
              play("tap");
              try {
                await ready({ code: game.code });
              } catch (e) {
                setError(errorText(e));
              }
              setPending(false);
            }}
          >
            {label}
          </Button>
        )}
        {!game.youReady ? (
          <p className="text-sm text-muted-foreground">
            {game.opponentReady ? (
              <strong className="text-foreground">{opponentName} is ready.</strong>
            ) : (
              <span className="waiting-dots">{opponentName} isn&apos;t ready yet</span>
            )}
          </p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}

function FinishedView({
  game,
  opponentName,
  onCreateRoom,
}: {
  game: Game;
  opponentName: string;
  onCreateRoom: () => void;
}) {
  const result = game.result;
  const title = result?.outcome === "won" ? "You won." : result?.outcome === "lost" ? "You lost." : "No winner.";

  const won = result?.outcome === "won";

  return (
    <div className="flex flex-col gap-8">
      {won ? <Confetti /> : null}
      <div>
        <h2
          className={cn(
            "origin-left text-5xl font-extrabold tracking-[-0.035em] sm:text-6xl",
            won ? "anim-slam text-(--eq-green)" : "anim-sink",
          )}
        >
          {title}
        </h2>
        {result ? (
          <p className="anim-rise mt-3 max-w-prose text-lg text-muted-foreground" style={{ "--delay": "400ms" } as CSSProperties}>
            {result.reason}
          </p>
        ) : null}
      </div>
      <Reveal game={game} opponentName={opponentName} />
      <ReadyButton game={game} opponentName={opponentName} label="Play again in this room">
        <Button variant="outline" size="lg" className="h-11 text-base" onClick={onCreateRoom}>
          Create a new room
        </Button>
        <Link href="/history" className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 text-base" })}>
          Your matches
        </Link>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 text-base" })}>
          Back to all games
        </Link>
      </ReadyButton>
    </div>
  );
}
