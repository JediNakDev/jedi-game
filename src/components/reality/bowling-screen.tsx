"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Play } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { FRAMES, MAX_AIM, MAX_STAND, scoreSheet, type Sheet } from "../../../convex/lib/bowling";
import type { PlayerColor } from "../../../convex/lib/reality";
import { Confetti } from "@/components/confetti";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { BowlingBall } from "./bowling-art";
import { LANE_ASPECT, LaneView, useThrowPlayback, type Lane } from "./bowling-lane";
import { PlayerCard } from "./player-card";
import type { Pad, Room } from "./screen";

/** Holding space fills the power and empties it again, this long each way. */
const POWER_MS = 900;
const KEY_STEP = 0.75;

type Shown = Pick<Lane, "color" | "stand" | "aim" | "throws"> & { id: string; padId: string | null; name: string };

/** Bowling on the big screen: everyone's lanes side by side, and the score sheet. */
export function BowlingScreen({ room, pads, names }: { room: Room; pads: Pad[]; names: string[] }) {
  const { code, phase, run } = room;
  const lanes = useQuery(api.bowling.lanes, { code });
  const start = useMutation(api.bowling.start);
  const end = useMutation(api.bowling.end);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(change: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await change();
    } catch (e) {
      setError(errorText(e));
      play("error");
    }
    setPending(false);
  }

  const boxRef = useRef<HTMLDivElement>(null);
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (phase !== lastPhase.current && phase === "running") play("start");
    if (phase !== lastPhase.current && phase === "over") play("win");
    lastPhase.current = phase;
  }, [phase]);

  // Bring the lanes into view for the game.
  useEffect(() => {
    if (phase === "running") boxRef.current?.scrollIntoView({ block: "start" });
  }, [phase]);

  // When whoever is still bowling leaves, nobody's throw will end the game.
  const abandoned =
    phase === "running" &&
    lanes !== undefined &&
    lanes.length > 0 &&
    !lanes.some(
      (lane) =>
        !scoreSheet(lane.throws.map((t) => t.down)).done &&
        (lane.padId === null || pads.some((pad) => pad.id === lane.padId)),
    );
  useEffect(() => {
    if (!abandoned) return;
    // Retried, because the server may still be waiting for the phone to come back.
    const timer = setInterval(() => void end({ code, run, force: false }).catch(() => undefined), 3000);
    return () => clearInterval(timer);
  }, [abandoned, end, code, run]);

  const playing = phase !== "ready" && lanes !== undefined && lanes.length > 0;
  const nameOf = (lane: Lane) => {
    const twin = lanes!.some((other) => other.id !== lane.id && other.name === lane.name);
    return twin ? `${lane.name} (${lane.color})` : lane.name;
  };
  const idle = (id: string, padId: string | null, name: string, color: PlayerColor): Shown => ({
    id,
    padId,
    name,
    color,
    stand: 0,
    aim: 0,
    throws: [],
  });
  const shown: Shown[] = playing
    ? lanes.map((lane) => ({ ...lane, name: nameOf(lane) }))
    : pads.length > 0
      ? pads.map((pad, i) => idle(pad.id, pad.id, names[i], pad.color))
      : [idle("keyboard", null, room.hostName, "purple")];

  const leaders = phase === "over" ? room.results.filter((r) => r.place === 1) : [];
  const winner = leaders.length === 1 ? shown.find((lane) => lane.padId === leaders[0].padId) : undefined;
  const title =
    phase === "running"
      ? "Bowl!"
      : phase === "ready"
        ? "Ready to bowl?"
        : room.results.length === 1
          ? `${winner?.name ?? "You"} scored ${leaders[0]?.score ?? 0}`
          : winner
            ? `${winner.name} wins!`
            : "It's a tie!";
  const byKeyboard = phase === "running" && shown.length === 1 && shown[0].padId === null;
  const hint =
    phase === "running"
      ? byKeyboard
        ? "Left and right to move, A and D to aim. Hold space for power and let go to throw."
        : "Everyone bowls at once. Hold the ball on your phone, swing your arm and let go."
      : pads.length > 0
        ? "Start here or from any phone once everyone is in."
        : "Pair a phone below, or start now and play with the keyboard.";

  const waiting = pads.filter((pad) => phase !== "running" || !shown.some((lane) => lane.padId === pad.id));

  return (
    <div ref={boxRef} className="flex scroll-mt-4 flex-col gap-5">
      {phase === "over" && room.results.length > 1 && winner ? <Confetti key={run} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="status" className="min-w-0">
          <p key={title} className="anim-rise text-2xl font-extrabold tracking-tight break-words sm:text-3xl">
            {title}
          </p>
          <p className="text-muted-foreground">{hint}</p>
        </div>
        {phase === "running" ? (
          <Button
            variant="outline"
            size="lg"
            className="h-11 px-5 text-base"
            disabled={pending}
            onClick={() => void act(() => end({ code, run, force: true }))}
          >
            End game
          </Button>
        ) : (
          <Button
            size="lg"
            className="h-12 px-6 text-base"
            disabled={pending}
            onClick={(e) => {
              // So space throws the ball instead of pressing this again.
              e.currentTarget.blur();
              void act(() => start({ code }));
            }}
          >
            <Play />
            {phase === "over" ? "Play again" : pads.length > 1 ? `Start with ${pads.length} players` : "Start game"}
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="anim-shake text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <div className={cn("flex flex-col gap-5", playing && shown.length <= 2 && "lg:flex-row lg:items-start")}>
        <ul aria-label="Lanes" className={cn("flex justify-center gap-2 sm:gap-4", playing && shown.length <= 2 && "lg:shrink-0")}>
          {shown.map((lane) => (
            <PlayerLane
              key={`${run} ${phase === "ready"} ${lane.id}`}
              code={code}
              lane={lane}
              running={phase === "running"}
              keyboard={byKeyboard}
              onError={setError}
            />
          ))}
        </ul>
        {playing ? <div className="min-w-0 flex-1 overflow-x-auto rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]">
          <table className="w-full min-w-160 border-collapse text-center tabular-nums">
            <caption className="sr-only">Score sheet</caption>
            <thead>
              <tr className="text-sm text-muted-foreground">
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  Player
                </th>
                {Array.from({ length: FRAMES }, (_, i) => (
                  <th key={i} scope="col" className="w-13 py-2 font-medium">
                    {i + 1}
                  </th>
                ))}
                <th scope="col" className="px-4 py-2 font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((lane) => (
                <SheetRow key={`${run} ${lane.id}`} lane={lane} running={phase === "running"} />
              ))}
            </tbody>
          </table>
        </div> : null}
      </div>
      {waiting.length > 0 ? (
        <div className="flex flex-col gap-3">
          {phase === "running" ? <p className="font-bold">In the next game</p> : null}
          <ul aria-label="Players" className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {waiting.map((pad) => (
              <PlayerCard
                key={pad.id}
                name={names[pads.indexOf(pad)]}
                art={<BowlingBall color={pad.color} className="w-9 shrink-0" />}
              >
                <p className="text-sm text-muted-foreground">
                  {pads.length > 1 || pad.wins > 0 ? `${pad.wins} ${pad.wins === 1 ? "win" : "wins"}` : "Connected"}
                </p>
              </PlayerCard>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function PlayerLane({ code, lane, running, keyboard, onError }: {
  code: string;
  lane: Shown;
  running: boolean;
  keyboard: boolean;
  onError: (error: string | null) => void;
}) {
  const { landed, cleared, rolling, sheet } = useThrowPlayback(lane.throws);
  const [own, setOwn] = useState({ stand: lane.stand, aim: lane.aim });
  const place = keyboard ? own : lane;
  const ready = running && !rolling && !sheet.done;
  return (
    <li
      className="flex min-w-0 flex-1 flex-col gap-2"
      // As wide as fits, without the lane growing taller than the window.
      style={{ width: "11.5rem", maxWidth: `calc(max(20rem, min(36rem, 100dvh - 15rem)) * ${LANE_ASPECT})` }}
    >
      <div className="min-w-0 text-center">
        <p className="truncate text-sm font-bold sm:text-base">{lane.name}</p>
        <p className="text-2xl leading-tight font-extrabold tabular-nums sm:text-3xl">{sheet.score}</p>
      </div>
      <LaneView lane={{ ...lane, ...place }} cleared={cleared} landed={landed} aiming={ready || !running} />
      {keyboard ? (
        <KeyboardBowler
          code={code}
          ball={lane.throws.length}
          ready={ready}
          place={own}
          onMove={setOwn}
          onError={onError}
        />
      ) : null}
      <p className="text-center text-xs text-muted-foreground sm:text-sm">
        {sheet.done ? "Finished" : `Frame ${sheet.frame + 1}, ball ${sheet.ball + 1}`}
      </p>
    </li>
  );
}

const limit = (n: number, max: number) => Math.min(max, Math.max(-max, n));

/** Plays the lane with the keyboard, for when there's no phone. Shows the power meter. */
function KeyboardBowler({ code, ball, ready, place, onMove, onError }: {
  code: string;
  ball: number;
  ready: boolean;
  place: { stand: number; aim: number };
  onMove: (place: { stand: number; aim: number }) => void;
  onError: (error: string | null) => void;
}) {
  const roll = useMutation(api.bowling.roll);
  const heldSince = useRef<number | null>(null);
  const meter = useRef<HTMLDivElement>(null);

  const power = (since: number) => {
    const turns = (performance.now() - since) / POWER_MS;
    return 1 - Math.abs((turns % 2) - 1);
  };
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.target instanceof Element && e.target.closest("button, a, input, [role=dialog]")) return;
    const down = e.type === "keydown";
    if (e.key === " ") {
      e.preventDefault();
      if (down) {
        if (ready) heldSince.current ??= performance.now();
        return;
      }
      const since = heldSince.current;
      heldSince.current = null;
      if (since === null || !ready) return;
      onError(null);
      roll({ code, ball, ...place, speed: power(since), spin: 0 }).catch((e) => onError(errorText(e)));
      return;
    }
    if (!down || !ready || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === "arrowleft" || key === "arrowright") {
      e.preventDefault();
      onMove({ ...place, stand: limit(place.stand + (key === "arrowleft" ? -KEY_STEP : KEY_STEP), MAX_STAND) });
    } else if (key === "a" || key === "d") {
      onMove({ ...place, aim: limit(place.aim + (key === "a" ? -KEY_STEP : KEY_STEP), MAX_AIM) });
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    // Losing focus mid-hold never sends the key up.
    const drop = () => {
      heldSince.current = null;
    };
    window.addEventListener("keydown", listener);
    window.addEventListener("keyup", listener);
    window.addEventListener("blur", drop);
    let frame = requestAnimationFrame(function loop() {
      if (meter.current) {
        meter.current.style.width = `${heldSince.current === null ? 0 : power(heldSince.current) * 100}%`;
      }
      frame = requestAnimationFrame(loop);
    });
    return () => {
      window.removeEventListener("keydown", listener);
      window.removeEventListener("keyup", listener);
      window.removeEventListener("blur", drop);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div role="img" aria-label="Power" className="h-3 overflow-hidden rounded-full bg-muted">
      <div ref={meter} className="h-full bg-(--eq-green)" style={{ width: 0 }} />
    </div>
  );
}

function SheetRow({ lane, running }: { lane: Shown; running: boolean }) {
  const { sheet } = useThrowPlayback(lane.throws);
  return (
    <tr className="border-t">
      <th scope="row" className="max-w-44 px-4 py-2 text-left font-bold">
        <span className="flex items-center gap-2">
          <BowlingBall color={lane.color} className="size-5 shrink-0" />
          <span className="truncate">{lane.name}</span>
        </span>
      </th>
      {sheet.frames.map((frame, i) => (
        <td key={i} className={cn("border-l px-1 py-1.5", running && i === sheet.frame && "bg-muted")}>
          <FrameCell frame={frame} />
        </td>
      ))}
      <td className="border-l px-4 text-lg font-extrabold">{sheet.score}</td>
    </tr>
  );
}

function FrameCell({ frame }: { frame: Sheet["frames"][number] }) {
  return (
    <>
      <span className="block h-5 text-sm leading-5 text-muted-foreground">{frame.marks.join(" ")}</span>
      <span className="block h-6 leading-6 font-bold">{frame.total}</span>
    </>
  );
}
