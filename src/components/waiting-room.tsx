"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Check, Copy, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";

export function PlayerSlot({ label, name, you }: { label: string; name: string | null; you: boolean }) {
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

export type RoomInfo = {
  code: string;
  role: "player" | "visitor";
  isHost: boolean;
  host: { name: string; isYou: boolean };
  guest: { name: string; isYou: boolean } | null;
};

/**
 * The room before the game starts, shared by every game: the code and invite
 * link, both player slots, and Start (for the creator) or Join (for visitors).
 */
export function WaitingRoom({
  game,
  onJoin,
  onStart,
  details,
  startHint,
}: {
  game: RoomInfo;
  onJoin: () => Promise<unknown>;
  onStart: () => Promise<unknown>;
  /** The room's settings, shown under the player slots. */
  details: ReactNode;
  /** Shown under Start once both players are in. */
  startHint: string;
}) {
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

      <div className="-mt-4 flex items-start gap-2 text-sm text-muted-foreground">
        <Settings2 className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="anim-rise">
          {details}
          {game.isHost ? " Change it in settings." : ""}
        </div>
      </div>

      <div className="flex flex-col items-start gap-3">
        {game.isHost ? (
          <>
            <Button
              size="lg"
              className="h-12 px-6 text-base"
              disabled={!full || pending}
              onClick={() => run(onStart)}
            >
              Start game
            </Button>
            <p className="text-sm text-muted-foreground">
              {full ? startHint : "You can start once your opponent joins."}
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
            onClick={() => run(onJoin)}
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
