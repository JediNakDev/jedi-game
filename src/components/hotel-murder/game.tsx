import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { Check, Eye, EyeOff, KeyRound, Moon, Sun, Sunset } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { DAYS, roles } from "../../../convex/lib/hotelMurder";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/confetti";
import { play } from "@/lib/sound";
import type { Room } from "./app";
import { useAction } from "./use-action";
import { HotelBoard } from "./board";

export function Clock({ deadline }: { deadline: number }) {
  const [now, setNow] = useState(Date.now);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, []);
  return (
    <span role="timer" className="font-extrabold tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

export function Game({ room, token }: { room: Room; token?: string }) {
  const { phase, day, roster, deadline, news, submitted, me } = room;
  const night = phase === "night";
  const previous = useRef(phase);
  useEffect(() => {
    if (!token && previous.current !== phase) play(phase === "finished" ? "win" : night ? "start" : "check");
    previous.current = phase;
  }, [phase, token, night]);

  if (phase === "finished") return <Results room={room} screen={!token} />;
  const dusk = phase === "dusk";
  const Icon = dusk ? Sunset : night ? Moon : Sun;
  const title = `${night ? "Night" : dusk ? "Dusk" : "Day"} ${day} of ${DAYS}`;
  const clock = deadline && <Clock key={room.turn} deadline={deadline} />;
  const progress =
    phase === "day"
      ? "The room vote opens when the timer runs out."
      : `${submitted} of ${roster.filter((p) => !p.out).length} ${night ? "locked in" : "votes locked in"}`;
  const instruction = night
    ? "Everyone acts at once. Stay quiet and choose on your phone."
    : dusk
      ? "Vote for the murderer’s room on your phone."
      : "Compare clues and propose a room before dusk.";
  if (me && token)
    return (
      <div className="mx-auto grid w-full max-w-md gap-4">
        <div className="flex items-center justify-between text-xl font-bold">
          <span className="flex items-center gap-2">
            <Icon />
            {title}
          </span>
          {clock}
        </div>
        {news[0] && (
          <p role="status" className="font-semibold wrap-anywhere">
            {news[0]}
          </p>
        )}
        {me.out ? (
          <p>You’re out. Keep your clues secret and watch the rest on the host screen.</p>
        ) : (
          <PrivateCard room={room} me={me} token={token} />
        )}
        <p className="text-sm text-muted-foreground">{progress}</p>
      </div>
    );
  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr] lg:items-center">
      <HotelBoard room={room} />
      <div className="grid min-w-0 gap-4">
        <section
          key={room.turn}
          className="anim-rise grid gap-2 rounded-2xl bg-(--hotel-night) p-5 text-(--hotel-paper)"
        >
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Icon />
            {title}
          </h2>
          <div className="text-6xl leading-none text-(--hotel-brass)">{clock}</div>
          <p className="text-xl font-semibold">{instruction}</p>
          <p>{progress}</p>
          <div className="flex gap-1.5" aria-hidden>
            {Array.from({ length: DAYS }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full ${i < day ? "bg-(--hotel-brass)" : "bg-(--hotel-paper)/20"}`}
              />
            ))}
          </div>
        </section>
        {token && <p>You’re watching this game. Check in when the hotel reopens.</p>}
        <p className="text-2xl font-bold tracking-tight wrap-anywhere" role="status">
          {news[0] ?? "A murderer has checked in."}
        </p>
        <p className="text-sm font-semibold text-muted-foreground">
          Unmarked rooms may be occupied or empty.
        </p>
        <ul className="flex flex-wrap gap-2" aria-label="Guests">
          {roster.map((p) => (
            <li
              key={p.name}
              className={`rounded-md bg-card px-3 py-1 font-semibold wrap-anywhere ${p.out ? "text-muted-foreground line-through" : ""}`}
            >
              {p.name}
              {p.out && <span className="sr-only"> (out)</span>}
            </li>
          ))}
        </ul>
      </div>
      {news.length > 1 && (
        <ul className="space-y-1 wrap-anywhere text-muted-foreground">
          {news.slice(1).map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Phone = { room: Room; me: NonNullable<Room["me"]>; token: string };

function Actions({ room, me, token }: Phone) {
  const act = useMutation(api.hotelMurder.act);
  const { run, busy, alert } = useAction();
  const [choice, setChoice] = useState<number>();
  const { code, turn, roster } = room;
  const { action, role } = me;
  const vote = room.phase === "dusk";
  const hint = role in roles ? roles[role as keyof typeof roles] : "";
  const label = (target: number) => {
    switch (action?.kind) {
      case "room":
        return `Room ${target}`;
      case "person":
        return roster[target].name;
      case "floor":
        return `Floor ${target}`;
      case "column":
        return ["Left · 01", "Center · 02", "Right · 03"][target - 1];
      case "move":
        return target ? "Change rooms" : "Stay here";
      case "ready":
        return "Asleep";
    }
  };
  const submit = (target: number) =>
    run(async () => {
      await act({ code, token, turn, target });
      play("submit");
    });
  const select = (target: number) => {
    setChoice(target);
    play("tap");
  };
  const prompt = vote ? "Vote for the murderer’s room. A tie opens no room." : hint;
  return (
    <>
      {me.clues.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-card p-3 font-medium wrap-anywhere">
          {me.clues.map((clue, i) => (
            <li key={i}>{clue}</li>
          ))}
        </ul>
      )}
      {room.phase === "day" ? (
        <>
          <p>{hint}</p>
          <p className="text-muted-foreground">
            Discuss the clues. The room vote begins when the timer runs out.
          </p>
          <HotelBoard room={room} />
        </>
      ) : !action ? (
        <p role="status">Sleep until morning.</p>
      ) : action.kind === "ready" ? (
        <>
          <p>{hint}</p>
          <Button
            className="h-12 text-base"
            disabled={busy || me.choice !== undefined}
            onClick={() => submit(0)}
          >
            {me.choice !== undefined && <Check />} {me.choice !== undefined ? "Asleep" : "Sleep"}
          </Button>
        </>
      ) : me.choice !== undefined ? (
        <>
          <p role="status" className="flex items-center gap-2 font-bold wrap-anywhere">
            <Check /> Locked in · {label(me.choice)}
          </p>
          {!vote && role !== "Assistant" && (
            <p className="text-muted-foreground">Your result arrives at dawn.</p>
          )}
        </>
      ) : (
        <>
          <p role="status">{prompt}</p>
          {action.kind === "room" ? (
            <HotelBoard room={room} options={busy ? [] : action.options} choice={choice} choose={select} />
          ) : (
            <div className={action.kind === "column" ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
              {action.options.map((n) => (
                <Button
                  key={n}
                  variant={choice === n ? "default" : "outline"}
                  aria-pressed={choice === n}
                  className="h-auto min-h-12 min-w-0 py-2 text-base font-bold whitespace-normal wrap-anywhere"
                  disabled={busy}
                  onClick={() => select(n)}
                >
                  {label(n)}
                </Button>
              ))}
            </div>
          )}
          <Button
            disabled={busy || choice === undefined}
            className="h-auto min-h-13 py-2 text-base whitespace-normal wrap-anywhere shadow-lg"
            onClick={() => choice !== undefined && submit(choice)}
          >
            {choice === undefined
              ? action.kind === "room"
                ? "Choose a room"
                : "Choose an option"
              : `${vote ? "Vote" : role === "Murderer" ? "Attack" : role === "Locksmith" ? "Lock" : "Confirm"} · ${label(choice)}`}
          </Button>
          {["floor", "column"].includes(action.kind) && <HotelBoard room={room} />}
        </>
      )}
      {alert}
    </>
  );
}

function PrivateCard({ room, me, token }: Phone) {
  const { roster, seat } = room;
  const [hidden, setHidden] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setHidden(!hidden)}
        aria-expanded={!hidden}
        className="flex items-center justify-between gap-3 rounded-2xl bg-(--hotel-night) p-4 text-left text-(--hotel-paper)"
      >
        {hidden ? (
          <>
            <span aria-live="polite">
              {me.action && me.choice === undefined && room.phase !== "day"
                ? "Your turn · Show private card"
                : "Show private card"}
            </span>
            <Eye />
          </>
        ) : (
          <>
            <span className="min-w-0">
              <span className="block truncate">{roster[seat].name}</span>
              <strong className="block text-xl leading-tight wrap-anywhere">{me.role}</strong>
            </span>
            <span className="flex items-center gap-2 border-l border-dashed pl-3 text-lg font-bold whitespace-nowrap text-(--hotel-brass)">
              <KeyRound size={18} />
              Room {me.room}
            </span>
            <EyeOff aria-label="Hide private card" className="size-5 shrink-0" />
          </>
        )}
      </button>
      {!hidden && <Actions key={room.turn} room={room} me={me} token={token} />}
    </>
  );
}

function Results({ room, screen }: { room: Room; screen: boolean }) {
  const reopen = useMutation(api.hotelMurder.reopen);
  const { run, busy, alert } = useAction();
  const killer = room.roster.find((p) => p.reveal?.role === "Murderer")!;
  const won = room.me?.won;
  const result =
    room.ending === "caught"
      ? "The innocents win!"
      : room.ending === "drunk"
        ? "The Drunk wins alone!"
        : "The murderer’s side wins!";
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5">
      {(screen || won) && <Confetti />}
      <div
        role="status"
        className="anim-rise grid gap-2 rounded-3xl bg-(--hotel-night) p-6 text-(--hotel-paper)"
      >
        <h2 className="text-4xl font-extrabold tracking-tight text-(--hotel-brass)">{result}</h2>
        <p className="text-xl wrap-anywhere">
          {room.news[0]} {killer.name} was the murderer.
        </p>
        {room.ending === "escaped" && <p>The murderer escaped after four days.</p>}
        {room.ending === "alone" && <p>The murderer’s side has reached parity.</p>}
      </div>
      {screen ? (
        <HotelBoard room={room} />
      ) : (
        <ul className="divide-y">
          {room.roster.map((p, i) => (
            <li key={p.name} className="flex items-center justify-between gap-2 py-3">
              <strong className="wrap-anywhere">
                {p.name}
                {room.seat === i ? " (you)" : ""}
              </strong>
              <span className="text-right">
                {p.reveal?.role} · Room {p.reveal?.room}
              </span>
            </li>
          ))}
        </ul>
      )}
      {screen && (
        <Button
          className="h-12 text-lg"
          disabled={busy}
          onClick={() => run(() => reopen({ code: room.code }))}
        >
          Play again in this hotel
        </Button>
      )}
      {room.me && (
        <Link className="font-bold underline" href="/history">
          Your matches
        </Link>
      )}
      {alert}
    </div>
  );
}
