import { useState } from "react";
import { useMutation } from "convex/react";
import { Layers, Minus, Plus } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { bonuses, designOf, GOLD, priceFor, qualifying, type Action } from "../../../convex/lib/gemGuild";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { useAction } from "../hotel-murder/use-action";
import { Clock } from "../hotel-murder/game";
import { CardFace, cardLabel, GemCount, GemRow, GEMS, LEVELS, PatronFace } from "./card";
import { Results, useTableSounds } from "./results";
import type { Room } from "./app";

const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0);
const none = [0, 0, 0, 0, 0, 0];
const heading = "text-sm font-bold text-muted-foreground";

export function Phone({ room, token }: { room: Room; token: string }) {
  useTableSounds(room);
  if (room.seat < 0)
    return <p className="text-lg">This game has already started. Ask the host to add you when it ends.</p>;
  if (room.state!.finished) return <Results room={room} host={false} />;
  if (room.state!.players[room.seat].left) return <p className="text-lg">You left this game. You can join the next one.</p>;
  // A new turn starts with nothing picked and no dialog open.
  return <Hand key={room.turn} room={room} token={token} />;
}

function Hand({ room, token }: { room: Room; token: string }) {
  const act = useMutation(api.gemGuild.act);
  const leave = useMutation(api.gemGuild.leave);
  const { run, busy, alert } = useAction();
  const [picked, setPicked] = useState<number[]>([]);
  const [card, setCard] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** An action still waiting for tokens to return or a patron to choose. */
  const [pending, setPending] = useState<{ action: Action; gains: number[]; patrons: number[] } | null>(null);
  const s = room.state!;
  const me = s.players[room.seat];
  const reserved = room.me!.reserved;
  const mine = bonuses(me.cards);
  const myTurn = s.current === room.seat;
  const held = sum(me.tokens);

  const shortOf = (id: number) => priceFor(id, mine).map((n, g) => Math.max(0, n - me.tokens[g]));
  const canBuy = (id: number) => sum(shortOf(id)) <= me.tokens[GOLD];

  const send = (action: Action) =>
    run(async () => {
      await act({ code: room.code, token, turn: room.turn, action });
      play("submit");
    });
  function choose(action: Action, gains = none) {
    setCard(null);
    const patrons = qualifying(s.patrons, action.kind === "buy" ? [...me.cards, action.card] : me.cards);
    if (held + sum(gains) > 10 || patrons.length > 1) setPending({ action, gains, patrons });
    else void send(action);
  }
  const goldGain = [0, 0, 0, 0, 0, s.supply[GOLD] > 0 ? 1 : 0];

  // Tapping a gem picks it, then a second of it if the rules allow, then puts it back.
  const colors = s.supply.slice(0, GOLD).filter((n) => n > 0).length;
  function pick(g: number) {
    play("tap");
    if (!picked.includes(g)) setPicked(picked.length >= 3 || picked[0] === picked[1] && picked.length === 2 ? [g] : [...picked, g]);
    else if (picked.length === 1 && s.supply[g] >= 4) setPicked([g, g]);
    else setPicked(picked.filter((x) => x !== g));
  }
  const pair = picked.length === 2 && picked[0] === picked[1];
  const canTake = pair || (picked.length > 0 && picked.length === Math.min(3, colors));
  const canPass = colors === 0 && reserved.length >= 3 && ![...s.rows.flat(), ...reserved].some(canBuy);

  const cardButton = (id: number) => (
    <li key={id}>
      <button type="button" aria-label={cardLabel(id)} onClick={() => setCard(id)} className="block w-full rounded-lg text-left focus-visible:ring-3 focus-visible:ring-ring">
        <CardFace id={id} ready={canBuy(id)} className="h-30" />
      </button>
    </li>
  );

  return (
    <div className="mx-auto grid w-full max-w-md gap-4">
      <div role="status" className={cn("flex items-center justify-between gap-3 rounded-xl px-4 py-3", myTurn ? "bg-primary text-primary-foreground" : "bg-card")}>
        <span className="min-w-0">
          <strong className="block text-xl leading-tight wrap-anywhere">{myTurn ? "Your turn" : `${s.players[s.current].name}’s turn`}</strong>
          <span className="text-sm opacity-80">{s.endAt !== null ? "Last round. " : ""}{s.lastMove}</span>
        </span>
        {room.deadline && <span className="text-xl"><Clock deadline={room.deadline} /></span>}
      </div>

      <section className="grid gap-2 rounded-xl bg-card p-3 inset-ring inset-ring-border">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold wrap-anywhere">{me.name}</h2>
          <span className="text-2xl font-extrabold tabular-nums">{me.points} <span className="text-sm font-semibold">of 15 points</span></span>
        </div>
        <span className={heading}>Your tokens, {held} of 10</span>
        <GemRow counts={me.tokens} all className="h-7 min-w-10" />
        <span className={heading}>Your card bonuses</span>
        <GemRow counts={mine} square all className="h-7 min-w-10" />
        {reserved.length > 0 && (
          <>
            <span className={heading}>Reserved, only you can see these</span>
            <ul className="grid grid-cols-4 gap-1.5">{reserved.map(cardButton)}</ul>
          </>
        )}
      </section>

      <section className="grid gap-2">
        <h3 className={heading}>Cards. A green outline means you can buy it.</h3>
        {[2, 1, 0].map((level) => (
          <ul key={level} aria-label={`Level ${level + 1}`} className="grid grid-cols-4 gap-1.5">
            {s.rows[level].map(cardButton)}
          </ul>
        ))}
      </section>

      <section className="grid gap-2">
        <h3 className={heading}>Reserve the top card of a deck, unseen</h3>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((level) => (
            <Button
              key={level}
              variant="outline"
              className="h-11"
              disabled={!myTurn || busy || reserved.length >= 3 || s.deckCounts[level] === 0}
              onClick={() => choose({ kind: "reserve", source: "deck", level: level + 1 }, goldGain)}
            >
              <Layers /> {LEVELS[level]} <span className="text-muted-foreground">{s.deckCounts[level]}</span>
            </Button>
          ))}
        </div>
      </section>

      <section className="grid gap-2">
        <h3 className={heading}>Patrons visit when your card bonuses match</h3>
        <ul className="grid grid-cols-2 gap-2">{s.patrons.map((p) => <li key={p}><PatronFace patron={p} /></li>)}</ul>
      </section>

      <section className="grid gap-2">
        <h3 className={heading}>Everyone else</h3>
        <ul className="grid gap-2">
          {s.players.map((p, i) => i !== room.seat && (
            <li key={i} className={cn("grid gap-1.5 rounded-xl bg-card p-3 inset-ring inset-ring-border", p.left && "opacity-50")}>
              <span className="flex justify-between gap-2 font-bold">
                <span className="wrap-anywhere">{p.name}{p.left ? " left" : ""}</span>
                <span className="shrink-0">{p.points} points, {p.reservedCount} reserved</span>
              </span>
              <GemRow counts={bonuses(p.cards)} square />
              <GemRow counts={p.tokens} />
            </li>
          ))}
        </ul>
      </section>

      <Button variant="ghost" className="h-11 text-muted-foreground" onClick={() => setLeaving(true)}>Leave game</Button>

      <div className="sticky bottom-0 -mx-4 grid gap-2 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {alert}
        <div className="grid grid-cols-6 gap-1.5">
          {s.supply.map((n, g) => {
            const count = picked.filter((x) => x === g).length;
            const { name, fill, ink, Icon } = GEMS[g];
            return (
              <button
                key={g}
                type="button"
                aria-label={`${name}, ${n} left${count ? `, ${count} picked` : ""}`}
                aria-pressed={g === GOLD ? undefined : count > 0}
                disabled={!myTurn || busy || n === 0 || g === GOLD}
                onClick={() => pick(g)}
                className={cn(
                  "relative flex h-12 items-center justify-center gap-1 rounded-full font-extrabold tabular-nums inset-ring inset-ring-black/15 focus-visible:ring-3 focus-visible:ring-ring",
                  count > 0 && "outline-3 outline-offset-1 outline-foreground",
                  (n === 0 || !myTurn) && "opacity-50",
                )}
                style={{ background: fill, color: ink }}
              >
                <Icon aria-hidden className="size-4" strokeWidth={2.5} />
                {n}
                {count > 0 && (
                  <span className="anim-pop absolute -top-2 -right-1 grid size-6 place-items-center rounded-full bg-primary text-xs text-primary-foreground">+{count}</span>
                )}
              </button>
            );
          })}
        </div>
        {canPass ? (
          <Button className="h-12 text-base" disabled={!myTurn || busy} onClick={() => choose({ kind: "pass" })}>No moves left. Pass</Button>
        ) : (
          <Button className="h-12 text-base" disabled={!myTurn || busy || !canTake} onClick={() => choose({ kind: "take", gems: picked }, none.map((_, g) => picked.filter((x) => x === g).length))}>
            {!myTurn ? "Wait for your turn" : canTake ? `Take ${picked.length} ${picked.length === 1 ? "gem" : "gems"}` : colors === 0 ? "Buy or reserve a card" : "Pick 3 gems, or tap one twice for a pair"}
          </Button>
        )}
      </div>

      <Dialog open={card !== null} onOpenChange={(open) => !open && setCard(null)}>
        {card !== null && (
          <DialogContent className="gap-4 text-base">
            <DialogTitle className="pr-8 text-2xl font-extrabold">{designOf(card).name}</DialogTitle>
            <DialogDescription className="text-base">
              Worth {designOf(card).points} points. Takes 1 {GEMS[card % 5].name.toLowerCase()} off every later card.
            </DialogDescription>
            <div className="grid grid-cols-[6rem_1fr] items-start gap-4">
              <CardFace id={card} className="h-32" />
              <div className="grid gap-1.5">
                <span className={heading}>You pay</span>
                {sum(priceFor(card, mine)) ? <GemRow counts={priceFor(card, mine)} className="h-7" /> : <strong>Nothing</strong>}
                {sum(shortOf(card)) > 0 && (
                  <>
                    <span className={heading}>{canBuy(card) ? "Gold covers" : "You’re missing"}</span>
                    <GemRow counts={shortOf(card)} className="h-7" />
                    {!canBuy(card) && me.tokens[GOLD] > 0 && <span className="text-sm">Your {me.tokens[GOLD]} gold can stand in for some.</span>}
                  </>
                )}
              </div>
            </div>
            <Button className="h-12 text-base" disabled={!myTurn || busy || !canBuy(card)} onClick={() => choose({ kind: "buy", card, source: reserved.includes(card) ? "reserve" : "table" })}>
              Buy
            </Button>
            {!reserved.includes(card) && (
              <Button variant="outline" className="h-12 text-base" disabled={!myTurn || busy || reserved.length >= 3} onClick={() => choose({ kind: "reserve", source: "table", card }, goldGain)}>
                {reserved.length >= 3 ? "You already have 3 reserved" : goldGain[GOLD] ? "Reserve and take 1 gold" : "Reserve"}
              </Button>
            )}
            {!myTurn && <p className="text-sm text-muted-foreground">Wait for your turn to buy or reserve.</p>}
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        {pending && <Finish {...pending} tokens={me.tokens} busy={busy} onSend={send} alert={alert} />}
      </Dialog>

      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="text-base">
          <DialogTitle className="text-2xl font-extrabold">Leave this game?</DialogTitle>
          <DialogDescription className="text-base">It counts as a loss, and you can’t come back until the next game.</DialogDescription>
          <Button variant="destructive" className="h-12 text-base" disabled={busy} onClick={() => run(async () => { await leave({ code: room.code, name: me.name }); setLeaving(false); })}>
            Leave game
          </Button>
          {alert}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Asks for what a turn still needs: tokens over ten to return, and which patron to welcome. */
function Finish({ action, gains, patrons, tokens, busy, onSend, alert }: {
  action: Action;
  gains: number[];
  patrons: number[];
  tokens: number[];
  busy: boolean;
  onSend: (action: Action) => Promise<void>;
  alert: React.ReactNode;
}) {
  const [returns, setReturns] = useState(none);
  const [patron, setPatron] = useState<number | null>(null);
  const after = tokens.map((n, g) => n + gains[g]);
  const extra = Math.max(0, sum(after) - 10);
  const left = extra - sum(returns);
  const change = (g: number, by: number) => setReturns(returns.map((n, i) => (i === g ? n + by : n)));
  const needsPatron = patrons.length > 1;
  return (
    <DialogContent className="max-h-[90dvh] gap-4 overflow-y-auto text-base">
      <DialogTitle className="pr-8 text-2xl font-extrabold">{extra ? "Too many tokens" : "Choose a patron"}</DialogTitle>
      <DialogDescription className="text-base">
        {extra ? `You can hold 10. Return ${extra}${needsPatron ? ", and choose which patron visits" : ""}.` : "More than one wants to visit. The others may come next turn."}
      </DialogDescription>
      {extra > 0 && (
        <ul className="grid gap-1">
          {after.map((n, g) => n > 0 && (
            <li key={g} className="flex items-center gap-2">
              <GemCount gem={g} n={n - returns[g]} className="h-8 min-w-14 text-base" />
              <span className="flex-1">{GEMS[g].name}</span>
              <Button variant="outline" className="size-11" aria-label={`Keep one ${GEMS[g].name}`} disabled={returns[g] === 0} onClick={() => change(g, -1)}><Plus /></Button>
              <Button variant="outline" className="size-11" aria-label={`Return one ${GEMS[g].name}`} disabled={left === 0 || returns[g] >= n} onClick={() => change(g, 1)}><Minus /></Button>
            </li>
          ))}
        </ul>
      )}
      {needsPatron && (
        <div className="grid grid-cols-2 gap-2">
          {patrons.map((p) => (
            <button key={p} type="button" aria-pressed={patron === p} onClick={() => setPatron(p)} className="rounded-lg text-left aria-pressed:outline-3 aria-pressed:outline-ring">
              <PatronFace patron={p} />
            </button>
          ))}
        </div>
      )}
      <Button
        className="h-12 text-base"
        disabled={busy || left > 0 || (needsPatron && patron === null)}
        onClick={() => onSend({ ...action, ...(extra ? { returns } : {}), ...(needsPatron ? { patron: patron! } : {}) } as Action)}
      >
        {left > 0 ? `Return ${left} more` : "Finish turn"}
      </Button>
      {alert}
    </DialogContent>
  );
}
