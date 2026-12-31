import { useEffect, useRef } from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Confetti } from "@/components/confetti";
import { play } from "@/lib/sound";
import { useAction } from "../hotel-murder/use-action";
import type { Room } from "./app";

type Table = NonNullable<Room["state"]>;

/** Plays sounds as the table changes. Nothing plays for the state the page loads with. */
export function useTableSounds(room: Room) {
  const seen = useRef(room);
  useEffect(() => {
    const before = seen.current;
    seen.current = room;
    if (before.turn === room.turn && before.phase === room.phase) return;
    const s = room.state!;
    if (s.finished) play(room.seat < 0 || s.winners.includes(room.seat) ? "win" : "lose");
    else if (s.current === room.seat) play("check");
    else if (room.seat < 0) play(s.lastMove.includes("bought") ? "submit" : "move");
  }, [room]);
}

function headline(s: Table) {
  const names = s.winners.map((i) => s.players[i].name);
  return names.length === 1 ? `${names[0]} wins` : `${names.join(" and ")} share the win`;
}

/** Final standings, with the host's buttons when `host` is set. */
export function Results({ room, host }: { room: Room; host: boolean }) {
  const s = room.state!;
  const start = useMutation(api.gemGuild.start);
  const reopen = useMutation(api.gemGuild.reopen);
  const { run, busy, alert } = useAction();
  const order = s.players
    .map((p, i) => ({ ...p, seat: i, won: s.winners.includes(i) }))
    .sort((a, b) => Number(a.left) - Number(b.left) || Number(b.won) - Number(a.won) || b.points - a.points || a.cards.length - b.cards.length);
  return (
    <div className="mx-auto grid w-full max-w-xl gap-6">
      {(host || s.winners.includes(room.seat)) && <Confetti />}
      <h2 className="anim-slam text-center text-4xl font-extrabold tracking-tight wrap-anywhere sm:text-6xl">{headline(s)}</h2>
      <ol className="grid gap-2">
        {order.map((p) => (
          <li key={p.seat} className="flex items-center gap-3 rounded-xl bg-card px-4 py-3 inset-ring inset-ring-border">
            <span className="w-10 text-3xl font-extrabold tabular-nums">{p.points}</span>
            <span className="min-w-0 flex-1 font-bold wrap-anywhere">
              {p.name}
              {p.seat === room.seat ? " (you)" : ""}
            </span>
            <span className="text-right text-sm text-muted-foreground">
              {p.left ? "Left the game" : `${p.cards.length} ${p.cards.length === 1 ? "card" : "cards"}, ${p.patrons.length} ${p.patrons.length === 1 ? "patron" : "patrons"}`}
            </span>
          </li>
        ))}
      </ol>
      {host ? (
        <div className="flex flex-wrap justify-center gap-3">
          <Button className="h-12 px-6 text-base" disabled={busy} onClick={() => run(() => start({ code: room.code }))}>
            Play again
          </Button>
          <Button variant="outline" className="h-12 px-6 text-base" disabled={busy} onClick={() => run(() => reopen({ code: room.code }))}>
            Change players
          </Button>
        </div>
      ) : (
        <>
          <p className="text-center text-muted-foreground">The host can start another game from the shared screen.</p>
          <Link href="/history" className={buttonVariants({ variant: "outline", className: "h-12" })}>
            Your matches
          </Link>
        </>
      )}
      {alert}
    </div>
  );
}
