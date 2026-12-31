"use client";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { bonuses, winners } from "../../../convex/lib/gemGuild";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/confetti";
import { play } from "@/lib/sound";
import { useAction } from "../hotel-murder/use-action";
import { CardView, GemIcon, GemPips, PatronView } from "./card";
import type { Room } from "./app";

export function Screen({ room }: { room: Room }) {
  const { run, busy, alert } = useAction();
  const skip = useMutation(api.gemGuild.skip);
  const start = useMutation(api.gemGuild.start);
  const s = room.state!;
  const win = s.finished ? winners({ ...s, decks: s.deckCounts.map((n) => Array(n).fill(0)), players: s.players.map((p) => ({ ...p, reserved: Array(p.reservedCount).fill(0) })) }) : [];
  return (
    <div className="relative grid gap-4">
      {s.finished && <Confetti />}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-extrabold sm:text-3xl">{s.finished ? "Game over" : `Turn: ${s.players[s.current]?.name ?? ""}`}</h2>
        <span className="text-muted-foreground">{s.lastMove}</span>
        {room.isHost && !s.finished && <Button variant="outline" className="h-10 min-h-10" disabled={busy} onClick={() => run(() => skip({ code: room.code }))}>Skip turn</Button>}
        {room.isHost && s.finished && <Button className="h-10 min-h-10" disabled={busy} onClick={() => run(async () => { await start({ code: room.code }); play("start"); })}>Play again</Button>}
      </div>
      {alert}
      <section className="grid gap-2">
        <h3 className="font-bold">Patrons</h3>
        <div className="flex flex-wrap gap-2">{s.patrons.map((p) => <PatronView key={p} patron={p} />)}</div>
      </section>
      <section className="grid gap-3">
        <h3 className="font-bold">Supply</h3>
        <div className="flex flex-wrap gap-3">{s.supply.map((n, g) => <span key={g} className="inline-flex min-h-10 items-center gap-1 font-bold"><GemIcon gem={g} className="size-6" />{n}</span>)}</div>
      </section>
      {s.rows.map((row, i) => (
        <section key={i} className="grid gap-2">
          <h3 className="font-bold">Level {i + 1} · deck {s.deckCounts[i]}</h3>
          <div className="flex flex-wrap gap-2">{row.map((id) => <CardView key={id} id={id} />)}</div>
        </section>
      ))}
      <section className="grid gap-2">
        <h3 className="font-bold">Players</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {s.players.map((p, i) => (
            <div key={i} className={`rounded-xl border bg-card p-3 ${i === s.current && !s.finished ? "ring-2 ring-primary" : ""}`}>
              <p className="font-bold">{p.name} · {p.points} pts · {p.cards.length} cards · {p.reservedCount} reserved {win.includes(i) ? "· Winner" : ""}</p>
              <GemPips counts={p.tokens} />
              <p className="text-sm text-muted-foreground">Bonuses: <GemPips counts={bonuses(p.cards)} className="size-3.5" /></p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
