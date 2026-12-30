"use client";

import { useEffect, useRef, useState } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import { Play } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { FRAMES, MAX_AIM, rackBefore } from "../../../convex/lib/bowling";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { FlickMeter, SwingMeter, type Flick, type Swing } from "@/lib/swing";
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
/** Inches the aim moves at the pins for a flick leaning one pixel sideways for each one up. */
const LEAN_AIM = 24;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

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
  const [place, setPlace] = useState({ stand: 0, aim: lane.aim });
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

  // Sends the target at a steady pace while they move, ending on where they stop.
  const lastSent = useRef(place);
  const lastUpdate = useRef(0);
  useEffect(() => {
    if (lastSent.current === place) return;
    const timer = setTimeout(() => {
      lastSent.current = place;
      lastUpdate.current = performance.now();
      void setAim({ code, padId, ...place }).catch(() => undefined);
    }, Math.max(0, lastUpdate.current + AIM_SEND_MS - performance.now()));
    return () => clearTimeout(timer);
  }, [place, setAim, code, padId]);

  async function send(swung: Swing | null, aim = place.aim) {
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
      await roll({ code, padId, ball, stand: place.stand, aim, speed: swung.speed, spin: swung.spin });
    } catch (e) {
      setNote(errorText(e));
      setSent(null);
    }
  }

  function release(at: number | null) {
    if (!holding) return;
    setHolding(false);
    if (at === null) return;
    const swung = swing.release();
    if (swung) return void send(swung);
    const flicked: Flick | null = flick.release(at);
    const aim = flicked ? clamp(place.aim + flicked.lean * LEAN_AIM, -MAX_AIM, MAX_AIM) : place.aim;
    void send(flicked, aim);
  }

  // The finger's path while holding, so a curved flick shows its curve.
  const trail = useRef<SVGPolylineElement>(null);
  function draw(e: React.PointerEvent<HTMLButtonElement>, start = false) {
    const line = trail.current;
    if (!line) return;
    const box = e.currentTarget.getBoundingClientRect();
    const points = start ? [] : (line.getAttribute("points") ?? "").split(" ").filter(Boolean);
    points.push(`${Math.round(e.clientX - box.left)},${Math.round(e.clientY - box.top)}`);
    line.setAttribute("points", points.join(" "));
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
          (works === false ? "Then flick it up. Curve the flick to hook it." : holding ? "Let go to throw." : "Swing your arm and let go."));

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
          draw(e, true);
          setNote(null);
          setHolding(true);
          play("tap");
          navigator.vibrate?.(15);
        }}
        onPointerMove={(e) => {
          if (!holding) return;
          const moves = e.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const m of moves.length ? moves : [e.nativeEvent]) flick.add(m.timeStamp, m.clientX, m.clientY);
          draw(e);
        }}
        onPointerUp={(e) => release(e.timeStamp)}
        onPointerCancel={() => release(null)}
        onClick={(e) => {
          // Zero means a key press or a screen reader, not a finger.
          if (e.detail === 0) void send(PLAIN_THROW);
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="relative m-4 flex min-h-0 flex-1 touch-none flex-col items-center justify-center gap-4 rounded-3xl bg-card px-6 text-center shadow-[inset_0_0_0_1px_var(--border)] outline-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring"
      >
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full overflow-visible transition-opacity duration-300"
          style={{ opacity: holding ? 0.6 : 0 }}
        >
          <polyline
            ref={trail}
            fill="none"
            stroke={`var(--player-${color})`}
            strokeWidth={10}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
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
        <label className="flex items-center gap-4 px-5 pb-5 font-bold">
          Aim
          <input
            type="range"
            min={-MAX_AIM}
            max={MAX_AIM}
            step={0.5}
            value={place.aim}
            disabled={busy || holding}
            onChange={(e) => setPlace({ stand: 0, aim: Number(e.target.value) })}
            className="h-12 min-w-0 flex-1 touch-none"
            style={{ accentColor: `var(--player-${color})` }}
          />
        </label>
      )}
    </>
  );
}
