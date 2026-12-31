"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { bonuses, PATRONS, type Action } from "../../../convex/lib/gemGuild";
import { Button } from "@/components/ui/button";
import { play } from "@/lib/sound";
import { useAction } from "../hotel-murder/use-action";
import { CardView, GemIcon, GemPips, PatronView, shortfall } from "./card";
import type { Room } from "./app";

function qualifyingFor(cards: number[]) {
  const b = bonuses(cards);
  return PATRONS.map((p, i) => i).filter((i) => PATRONS[i].need.every((n, j) => b[j] >= n));
}

export function Phone({ room, token }: { room: Room; token: string }) {
  const { run, alert } = useAction();
  const act = useMutation(api.gemGuild.act);
  const [picked, setPicked] = useState<number[]>([]);
  const [returns, setReturns] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [selected, setSelected] = useState<number | null>(null);
  const [patron, setPatron] = useState<number | undefined>(undefined);
  const s = room.state!;
  const me = s.players[room.seat];
  const myBonuses = bonuses(me.cards);
  const myTurn = !s.finished && s.current === room.seat;
  const total = me.tokens.reduce((a, b) => a + b, 0);
  const gains = picked.length;
  const over = total + gains > 10;
  const returned = returns.reduce((a, b) => a + b, 0);
  const canTake = picked.length > 0 && (!over || returned >= total + gains - 10);

  async function send(action: Action) {
    await run(async () => { await act({ code: room.code, token, turn: room.turn, action }); play("submit"); });
    setPicked([]); setReturns([0, 0, 0, 0, 0, 0]); setSelected(null); setPatron(undefined);
  }
  function pick(g: number) {
    setPicked((p) => {
      if (p.includes(g)) return p.filter((x) => x !== g);
      if (p.length >= 3) return p;
      if (p.length === 2 && p[0] === p[1] && p[0] !== g) return p;
      return [...p, g];
    });
  }
  const qual = selected !== null ? qualifyingFor([...me.cards, selected]) : qualifyingFor(me.cards);
  const patronNeeded = qual.length > 1;
  const withPatron = (a: Action): Action => patronNeeded && patron !== undefined ? { ...a, patron } : a;

  return (
    <div className="mx-auto grid w-full max-w-md gap-4 overflow-x-hidden">
      <div className={`rounded-xl border p-3 font-bold ${myTurn ? "border-primary bg-primary/10" : ""}`}>
        {s.finished ? "Game over — see the host screen." : myTurn ? "It’s your turn!" : `Waiting — ${s.players[s.current]?.name ?? ""} is playing.`}
      </div>
      <section className="grid gap-2 rounded-xl border bg-card p-3">
        <p className="font-bold">{me.name} · {me.points} pts</p>
        <p>Tokens: <GemPips counts={me.tokens} /></p>
        <p>Bonuses: <GemPips counts={myBonuses} className="size-3.5" /></p>
        <p>Reserved: {room.me?.reserved.length ? <span className="flex flex-wrap gap-2">{room.me.reserved.map((id) => <CardView key={id} id={id} myBonuses={myBonuses} small />)}</span> : "none"}</p>
      </section>
      {patronNeeded && (
        <section className="grid gap-2">
          <p className="font-bold">Choose a patron</p>
          {qual.map((p) => <button key={p} onClick={() => setPatron(p)} className={`min-h-10 rounded-xl border p-2 text-left ${patron === p ? "ring-2 ring-primary" : ""}`}><PatronView patron={p} bonuses={myBonuses} /></button>)}
        </section>
      )}
      <section className="grid gap-2">
        <h3 className="font-bold">Supply</h3>
        <div className="flex flex-wrap gap-2">
          {s.supply.slice(0, 5).map((n, g) => (
            <button key={g} disabled={!myTurn || n === 0} onClick={() => pick(g)} className={`flex min-h-10 min-w-10 items-center gap-1 rounded-lg border px-2 font-bold ${picked.includes(g) ? "ring-2 ring-primary" : ""}`}>
              <GemIcon gem={g} className="size-5" />{n}{picked.filter((x) => x === g).length ? ` ×${picked.filter((x) => x === g).length}` : ""}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Gold: {s.supply[5]}</p>
        {over && (
          <div className="grid gap-2">
            <p className="font-bold">Return {total + gains - 10} tokens (you hold {total}, taking {gains})</p>
            <div className="flex flex-wrap gap-2">
              {me.tokens.map((n, g) => (
                <span key={g} className="inline-flex min-h-10 items-center gap-1 rounded-lg border px-2">
                  <GemIcon gem={g} className="size-5" />
                  <button className="min-h-10 min-w-10 px-2" disabled={returns[g] <= 0} onClick={() => setReturns((r) => r.map((v, i) => i === g ? v - 1 : v))}>−</button>
                  {returns[g]}
                  <button className="min-h-10 min-w-10 px-2" disabled={returns[g] >= n + (picked.filter((x) => x === g).length)} onClick={() => setReturns((r) => r.map((v, i) => i === g ? v + 1 : v))}>+</button>
                </span>
              ))}
            </div>
          </div>
        )}
        <Button className="h-12" disabled={!myTurn || !canTake || (patronNeeded && patron === undefined)} onClick={() => send(withPatron({ kind: "take", gems: picked, returns }))}>Take gems</Button>
      </section>
      {s.rows.map((row, i) => (
        <section key={i} className="grid gap-2">
          <h3 className="font-bold">Level {i + 1} · deck {s.deckCounts[i]}</h3>
          <div className="flex flex-wrap gap-2">{row.map((id) => <CardView key={id} id={id} myBonuses={myBonuses} selected={selected === id} onClick={() => setSelected(id)} />)}</div>
          {s.deckCounts[i] > 0 && <Button variant="outline" className="h-12" disabled={!myTurn || me.reservedCount >= 3} onClick={() => send(withPatron({ kind: "reserve", source: "deck", level: i + 1, returns }))}>Reserve unseen level {i + 1} card</Button>}
        </section>
      ))}
      {selected !== null && (
        <section className="grid gap-2 rounded-xl border bg-card p-3">
          <p className="font-bold">Selected card</p>
          <CardView id={selected} myBonuses={myBonuses} />
          {(() => { const sf = shortfall(selected, me.tokens, myBonuses); return <p>{sf.affordable ? "You can afford it." : `Short: ${sf.short.map((g) => `${sf.price[g]} needed`).join(", ")}`}</p>; })()}
          <Button className="h-12" disabled={!myTurn || (patronNeeded && patron === undefined)} onClick={() => send(withPatron({ kind: "buy", card: selected, source: "table" }))}>Buy</Button>
          <Button variant="outline" className="h-12" disabled={!myTurn || me.reservedCount >= 3 || (patronNeeded && patron === undefined)} onClick={() => send(withPatron({ kind: "reserve", source: "table", card: selected, returns }))}>Reserve</Button>
        </section>
      )}
      <Button variant="outline" className="h-12" disabled={!myTurn} onClick={() => send(withPatron({ kind: "pass" }))}>Pass</Button>
      {alert}
    </div>
  );
}
