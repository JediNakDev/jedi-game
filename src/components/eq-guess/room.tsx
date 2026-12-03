"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Copy, Settings2 } from "lucide-react";
import { checkSecret, type Mark } from "../../../convex/lib/eqGuess";
import { Button, buttonVariants } from "@/components/ui/button";
import { play, type Sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { api } from "../../../convex/_generated/api";
import { Confetti } from "./confetti";
import { Countdown } from "./countdown";
import { EquationCells } from "./equation-cells";
import { EquationEntry } from "./equation-entry";
import { errorText } from "./lobby";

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

    let after = 0;
    const marked = game.yourGuesses.filter((r) => r.marks);
    if (marked.length > before.yourGuesses.filter((r) => r.marks).length) {
      const marks = marked.at(-1)!.marks!;
      [...marks].forEach((m, i) => play(markSound[m as Mark], i * FLIP_STEP + 0.1));
      after = marks.length * FLIP_STEP + 0.4;
    }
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

  return (
    <div className="flex flex-col gap-8">
      {game.phase === "waiting" ? null : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg">
            <span className="font-bold">{game.host.name}</span>
            <span className="text-muted-foreground"> vs </span>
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
        <WaitingRoom game={game} />
      ) : game.role === "visitor" ? (
        <Notice title="This game has already started.">
          Create your own room and send the code to a friend.
          <BackButton onLeave={onLeave} />
        </Notice>
      ) : game.phase === "setup" ? (
        <SetupView game={game} opponentName={opponentName} />
      ) : game.phase === "guessing" ? (
        <GuessingView game={game} opponentName={opponentName} />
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

function PlayerSlot({ label, name, you }: { label: string; name: string | null; you: boolean }) {
  return (
    <li
      key={name ?? "empty"}
      className={cn(
        "flex min-h-24 flex-col justify-center gap-1 rounded-2xl px-5 py-4",
        name ? "anim-sink bg-card shadow-[inset_0_0_0_1px_var(--border)]" : "border-2 border-dashed border-border",
      )}
    >
      <span className="text-sm text-muted-foreground">{label}</span>
      {name ? (
        <span className="text-xl font-bold break-words">
          {name}
          {you ? " (you)" : ""}
        </span>
      ) : (
        <span className="anim-breathe waiting-dots text-xl font-bold text-muted-foreground">
          Waiting for someone to join
        </span>
      )}
    </li>
  );
}

function WaitingRoom({ game }: { game: Game }) {
  const join = useMutation(api.eqGuess.join);
  const start = useMutation(api.eqGuess.start);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const full = game.guest !== null;

  const run = (action: () => Promise<unknown>) => {
    setPending(true);
    setError(null);
    action()
      .catch((e) => setError(errorText(e)))
      .finally(() => setPending(false));
  };

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h2 className="text-3xl font-extrabold tracking-[-0.03em]">
          {game.role === "visitor" ? `${game.host.name}'s room` : "Room"}{" "}
          <span className="inline-flex whitespace-nowrap tracking-[0.06em]">
            {[...game.code].map((c, i) => (
              <span key={i} className="anim-drop inline-block" style={{ "--delay": `${150 + i * 70}ms` } as CSSProperties}>
                {c}
              </span>
            ))}
          </span>
        </h2>
        {game.isHost && !full ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-muted-foreground">Send this code or the link to your opponent.</p>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href).then(
                  () => setCopied(true),
                  () => setCopied(false),
                );
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Link copied" : "Copy invite link"}
            </Button>
          </div>
        ) : null}
      </div>

      <ol className="grid gap-3 sm:grid-cols-2">
        <PlayerSlot label="Room creator" name={game.host.name} you={game.host.isYou} />
        <PlayerSlot label="Opponent" name={game.guest?.name ?? null} you={game.guest?.isYou ?? false} />
      </ol>

      <p className="-mt-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Settings2 className="size-4 shrink-0" aria-hidden />
        <span key={String(game.strictGuesses)} className="anim-rise">
          {guessModeText(game.strictGuesses)}
          {game.isHost ? " Change it in settings." : ""}
        </span>
      </p>

      <div className="flex flex-col items-start gap-3">
        {game.isHost ? (
          <>
            <Button
              size="lg"
              className="h-12 px-6 text-base"
              disabled={!full || pending}
              onClick={() => run(() => start({ code: game.code }))}
            >
              Start game
            </Button>
            <p className="text-sm text-muted-foreground">
              {full
                ? "When you start, you both get 5 minutes to write a secret equation."
                : "You can start once your opponent joins."}
            </p>
          </>
        ) : game.role === "player" ? (
          <p className="waiting-dots text-lg text-muted-foreground">
            You&apos;re in. Waiting for {game.host.name} to start the game
          </p>
        ) : full ? (
          <p className="text-lg text-muted-foreground">This room already has two players.</p>
        ) : (
          <Button
            size="lg"
            className="h-12 px-6 text-base"
            disabled={pending}
            onClick={() => run(() => join({ code: game.code }))}
          >
            Join room
          </Button>
        )}
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function SetupView({ game, opponentName }: { game: Game; opponentName: string }) {
  const submitSecret = useMutation(api.eqGuess.submitSecret);

  return (
    <div className="flex flex-col gap-6">
      {game.attempt > 0 ? (
        <p className="max-w-prose rounded-xl bg-muted px-4 py-3 font-medium">
          You both cracked it in the same round. Write new equations to play again.
        </p>
      ) : null}
      {game.yourSecret === null ? (
        <>
          <div>
            <h2 className="text-3xl font-extrabold tracking-[-0.03em]">Write your secret equation.</h2>
            <p className="mt-2 max-w-prose text-muted-foreground">
              It must be true and fill all 9 cells, with one =. ^ is worked out first, then × and ÷, then + and −.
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
      <div className="flex flex-wrap gap-3">
        <Button size="lg" className="h-11 text-base" onClick={onCreateRoom}>
          Create a new room
        </Button>
        <Link href="/history" className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 text-base" })}>
          Your matches
        </Link>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 text-base" })}>
          Back to all games
        </Link>
      </div>
    </div>
  );
}
