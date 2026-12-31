import { useMutation } from "convex/react";
import { BookmarkCheck, SkipForward } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { bonuses } from "../../../convex/lib/gemGuild";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAction } from "../hotel-murder/use-action";
import { Clock } from "../hotel-murder/game";
import { CardFace, cardLabel, GemCount, GemRow, LEVELS, PatronFace } from "./card";
import { Results, useTableSounds } from "./results";
import type { Room } from "./app";

/** The shared screen: everything on the table, and no player's reserved cards. */
export function Screen({ room }: { room: Room }) {
  const skip = useMutation(api.gemGuild.skip);
  const { run, busy, alert } = useAction();
  useTableSounds(room);
  const s = room.state!;
  if (s.finished) return <Results room={room} host />;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 key={room.turn} className="anim-rise text-3xl font-extrabold tracking-tight wrap-anywhere">{s.players[s.current].name}’s turn</h2>
        {room.deadline && <span className="text-2xl"><Clock key={room.turn} deadline={room.deadline} /></span>}
        <p role="status" className="min-w-0 flex-1 text-lg text-muted-foreground">
          {s.endAt !== null ? "Last round! " : ""}
          {s.lastMove && `${s.lastMove}.`}
        </p>
        <Button variant="ghost" className="h-10" disabled={busy} onClick={() => run(() => skip({ code: room.code, turn: room.turn }))}>
          <SkipForward /> Skip turn
        </Button>
      </div>
      {alert}
      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="grid gap-2">
          {[2, 1, 0].map((level) => (
            <ul key={level} aria-label={`Level ${level + 1} cards`} className="grid grid-cols-[3rem_repeat(4,1fr)] gap-2">
              <li className="grid place-content-center rounded-lg bg-primary text-center text-primary-foreground">
                <span className="text-xl font-extrabold">{LEVELS[level]}</span>
                <span className="text-sm tabular-nums">{s.deckCounts[level]}<span className="sr-only"> left in the deck</span></span>
              </li>
              {s.rows[level].map((id) => (
                <li key={id} className="anim-flip">
                  <span className="sr-only">{cardLabel(id)}</span>
                  <span aria-hidden><CardFace id={id} showName className="h-32" /></span>
                </li>
              ))}
            </ul>
          ))}
        </div>
        <div className="grid gap-3">
          <div aria-label="Tokens left" className="grid grid-cols-6 gap-2">
            {s.supply.map((n, g) => <GemCount key={g} gem={g} n={n} className={cn("h-11 text-xl", n === 0 && "opacity-35")} />)}
          </div>
          <ul aria-label="Patrons" className="grid grid-cols-3 gap-2">
            {s.patrons.map((p) => <li key={p}><PatronFace patron={p} /></li>)}
          </ul>
          <ol className="grid gap-2">
            {s.players.map((p, i) => (
              <li key={i} className={cn("grid gap-1 rounded-xl bg-card px-3 py-1.5 inset-ring inset-ring-border", i === s.current && "outline-3 outline-ring", p.left && "opacity-50")}>
                <span className="flex items-center gap-2">
                  <span className="text-2xl leading-none font-extrabold tabular-nums">{p.points}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{p.name}{p.left ? " left" : ""}</span>
                  <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                    <BookmarkCheck aria-hidden className="size-4" /> {p.reservedCount} reserved
                  </span>
                </span>
                <span className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                  <GemRow counts={bonuses(p.cards)} square all />
                  <GemRow counts={p.tokens} />
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
