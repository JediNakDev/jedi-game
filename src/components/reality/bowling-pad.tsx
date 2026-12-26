"use client";

import { useEffect, useRef, useState } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import { Play } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { FRAMES, MAX_AIM, MAX_STAND, rackBefore } from "../../../convex/lib/bowling";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { FlickMeter, SwingMeter, type Swing } from "@/lib/swing";
import { BowlingBall, PinSpots } from "./bowling-art";
import { throwName, useThrowPlayback, type Lane } from "./bowling-lane";
import { ControllerShell } from "./controller-shell";
import { resultText } from "./result-text";
import type { Room } from "./screen";
import { useAlivePads } from "./use-alive-pads";
import { useMotion } from "./use-motion";

/** How often a moving slider is sent to the screen. */
const AIM_SEND_MS = 120;
/** A throw for keyboards and screen readers, which can't swing. */
const PLAIN_THROW: Swing = { speed: 0.6, spin: 0 };

/** The phone as a bowler's arm: line up, hold the ball, swing and let go. */
export function BowlingController({ room, padId, onDisconnect }: {
  room: Room;
  padId: string;
  onDisconnect: () => void;
}) {
  const { code, phase } = room;
  const lanes = useQuery(api.bowling.lanes, { code });
  const start = useMutation(api.bowling.start);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pad = room.pads.find((p) => p.id === padId)!;
  const players = useAlivePads(room.pads).length;
  const lane = lanes?.find((l) => l.padId === padId);

  let body;
  if (phase === "running" && lane) {
    body = <Bowler key={lane.id} code={code} padId={padId} lane={lane} />;
  } else {
    const result = phase === "over" ? resultText(room, padId) : null;
    const { title, hint } =
      phase === "running"
        ? { title: "Game in progress", hint: "You're in the next one." }
        : (result ?? { title: "Ready to bowl?", hint: "Start once everyone is in." });
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <BowlingBall color={pad.color} className="w-36" />
        <div className="flex flex-col gap-1" aria-live="polite">
          <p className="text-4xl font-extrabold tracking-[-0.03em]">{title}</p>
          <p className="text-lg text-muted-foreground">{hint}</p>
        </div>
        {phase === "running" ? null : (
          <Button
            size="lg"
            className="h-14 px-8 text-lg"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              setError(null);
              play("submit");
              try {
                await start({ code, padId });
              } catch (e) {
                setError(errorText(e));
              }
              setPending(false);
            }}
          >
            <Play />
            {phase === "over" ? "Play again" : players > 1 ? `Start with ${players} players` : "Start game"}
          </Button>
        )}
        {error ? (
          <p role="alert" className="anim-shake text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <ControllerShell code={code} padId={padId} onDisconnect={onDisconnect}>
      {body}
    </ControllerShell>
  );
}

function Bowler({ code, padId, lane }: { code: string; padId: string; lane: Lane }) {
  const convex = useConvex();
  const roll = useMutation(api.bowling.roll);
  const setAim = useMutation(api.bowling.setAim);
  const { landed, cleared, rolling, sheet } = useThrowPlayback(lane.throws);
  const [place, setPlace] = useState({ stand: lane.stand, aim: lane.aim });
  const [holding, setHolding] = useState(false);
  /** The number of the throw on its way to the server. */
  const [sent, setSent] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [swing] = useState(() => new SwingMeter());
  const [flick] = useState(() => new FlickMeter());
  const works = useMotion((sample, turn) => swing.add(sample, turn));

  const ball = lane.throws.length;
  const busy = rolling || sent === ball;
  const { color } = lane;

  // Sends the sliders at a steady pace while they move, ending on where they stop.
  const lastSent = useRef(place);
  useEffect(() => {
    if (lastSent.current === place) return;
    const timer = setTimeout(() => {
      lastSent.current = place;
      void setAim({ code, padId, ...place }).catch(() => undefined);
    }, AIM_SEND_MS);
    return () => clearTimeout(timer);
  }, [place, setAim, code, padId]);

  async function send(swung: Swing | null) {
    if (busy || sheet.done) return;
    if (!swung) {
      setNote(works === false ? "Flick the ball up to throw it." : "Too gentle. Swing your arm, then let go.");
      return;
    }
    // Offline, the throw would wait and then roll by itself.
    if (!convex.connectionState().isWebSocketConnected) {
      setNote("You're offline. Try again in a moment.");
      return;
    }
    setNote(null);
    setSent(ball);
    navigator.vibrate?.(40);
    try {
      await roll({ code, padId, ball, ...place, ...swung });
    } catch (e) {
      setNote(errorText(e));
      setSent(null);
    }
  }

  function release(at: number | null) {
    if (!holding) return;
    setHolding(false);
    if (at !== null) void send(swing.release() ?? flick.release(at));
  }

  const result = landed > cleared ? throwName(lane.throws, cleared) : null;
  const title = result
    ? result.length === 1
      ? `${result} down`
      : result
    : sheet.done
      ? "All done!"
      : busy
        ? "Rolling"
        : holding
          ? "Now swing"
          : "Hold the ball";
  const hint =
    sheet.done && !busy
      ? `You scored ${sheet.score}. Waiting for the others.`
      : busy
        ? "Watch the screen."
        : (note ??
          (works === false ? "Then flick it up to throw." : holding ? "Let go to throw." : "Swing your arm and let go."));

  return (
    <>
      <div className="flex items-center justify-between gap-4 px-4 pt-4">
        <div>
          <p className="text-3xl leading-none font-extrabold tabular-nums">{sheet.score}</p>
          <p className="mt-1.5 text-muted-foreground">
            {sheet.done ? "Final score" : `Frame ${sheet.frame + 1} of ${FRAMES}, ball ${sheet.ball + 1}`}
          </p>
        </div>
        {sheet.done ? null : <PinSpots rack={rackBefore(lane.throws, Math.min(landed, ball))} className="h-14 shrink-0" />}
      </div>
      <button
        type="button"
        aria-label="Bowling ball. Hold, swing and let go"
        disabled={sheet.done}
        onPointerDown={(e) => {
          if (busy || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          swing.hold();
          flick.hold();
          flick.add(e.timeStamp, e.clientX, e.clientY);
          setNote(null);
          setHolding(true);
          play("tap");
          navigator.vibrate?.(15);
        }}
        onPointerMove={(e) => {
          if (holding) flick.add(e.timeStamp, e.clientX, e.clientY);
        }}
        onPointerUp={(e) => release(e.timeStamp)}
        onPointerCancel={() => release(null)}
        onClick={(e) => {
          // Zero means a key press or a screen reader, not a finger.
          if (e.detail === 0) void send(PLAIN_THROW);
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="m-4 flex min-h-0 flex-1 touch-none flex-col items-center justify-center gap-4 rounded-3xl bg-card px-6 text-center shadow-[inset_0_0_0_1px_var(--border)] outline-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring"
      >
        <span
          className="block transition-[scale,opacity] duration-150"
          style={{ scale: holding ? 1.15 : 1, opacity: busy ? 0.35 : 1 }}
        >
          <BowlingBall color={color} className="w-32" />
        </span>
        <span className="flex flex-col gap-1" aria-live="polite">
          <span className="text-4xl font-extrabold tracking-[-0.03em]">{title}</span>
          <span className="min-h-14 text-lg text-muted-foreground">{hint}</span>
        </span>
      </button>
      {sheet.done ? null : (
        <div className="grid gap-1 px-4 pb-5">
          {(
            [
              ["stand", "Stand", MAX_STAND],
              ["aim", "Aim", MAX_AIM],
            ] as const
          ).map(([key, label, max]) => (
            <label key={key} className="flex items-center gap-4">
              <span className="w-12 font-bold">{label}</span>
              <input
                type="range"
                min={-max}
                max={max}
                step={0.5}
                value={place[key]}
                disabled={busy}
                onChange={(e) => setPlace({ ...place, [key]: Number(e.target.value) })}
                className="h-11 min-w-0 flex-1 touch-none"
                style={{ accentColor: `var(--player-${color})` }}
              />
            </label>
          ))}
        </div>
      )}
    </>
  );
}
