"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { useConvex, useMutation } from "convex/react";
import { MonitorPlay, Smartphone, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { PAD_BEAT_MS } from "../../../convex/lib/reality";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errorText } from "@/lib/errors";
import { JumpDetector, type Sensitivity, type Vector } from "@/lib/jump-detector";
import { holdMusic } from "@/lib/music";
import { openPadLink, randomId, type PadLink } from "@/lib/pad-link";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import type { Room } from "./screen";
import { PixelSprite } from "./sprites";

const SENSITIVITIES: { value: Sensitivity; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
const SENSITIVITY_KEY = "reality-sensitivity";
const SENSITIVITY_EVENT = "realitysensitivitychange";
let chosenSensitivity: Sensitivity | null = null;

function readSensitivity(): Sensitivity {
  if (chosenSensitivity) return chosenSensitivity;
  try {
    const saved = localStorage.getItem(SENSITIVITY_KEY);
    return SENSITIVITIES.find((s) => s.value === saved)?.value ?? "medium";
  } catch {
    return "medium";
  }
}

function saveSensitivity(value: Sensitivity) {
  chosenSensitivity = value;
  try {
    localStorage.setItem(SENSITIVITY_KEY, value);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
  window.dispatchEvent(new Event(SENSITIVITY_EVENT));
}

function subscribeSensitivity(onChange: () => void) {
  window.addEventListener(SENSITIVITY_EVENT, onChange);
  return () => window.removeEventListener(SENSITIVITY_EVENT, onChange);
}

/** No reading by then means there's no sensor, or the browser keeps it from the page. */
const SENSOR_WAIT_MS = 2000;
/** Failed tries at a direct connection in a row before settling for the server. */
const MAX_LINK_FAILURES = 4;
const LINK_RETRY_MS = 1000;

/** iPhones only share motion after the player says yes, and only ask from a tap. */
async function askForMotion() {
  const sensor = typeof DeviceMotionEvent === "undefined" ? null : DeviceMotionEvent;
  const ask = (sensor as { requestPermission?: () => Promise<string> } | null)?.requestPermission;
  if (!ask) return;
  try {
    await ask.call(sensor);
  } catch {
    // Refused. No readings will arrive, and the controller offers tapping instead.
  }
}

const vector = (v: DeviceMotionEventAcceleration | null): Vector | null =>
  v && v.x !== null && v.y !== null && v.z !== null ? { x: v.x, y: v.y, z: v.z } : null;

/** Calls `onJump` when the phone is lifted. Returns whether its sensor works, or null before that's known. */
function useMotionJumps(sensitivity: Sensitivity, onJump: () => void) {
  const [works, setWorks] = useState<boolean | null>(null);
  const jumped = useEffectEvent(onJump);
  useEffect(() => {
    const detector = new JumpDetector(sensitivity);
    let heard = false;
    const timer = setTimeout(() => setWorks(false), SENSOR_WAIT_MS);
    const listener = (e: DeviceMotionEvent) => {
      const total = vector(e.accelerationIncludingGravity);
      if (!total) return;
      if (!heard) {
        heard = true;
        clearTimeout(timer);
        setWorks(true);
      }
      if (detector.add({ at: e.timeStamp, total, linear: vector(e.acceleration) })) jumped();
    };
    window.addEventListener("devicemotion", listener);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("devicemotion", listener);
    };
  }, [sensitivity]);
  return works;
}

/** Keeps a direct connection to the screen, and sends jumps by it or by the server. */
function useSendJump(room: Room, padId: string) {
  const convex = useConvex();
  const sendOffer = useMutation(api.reality.offer);
  const relay = useMutation(api.reality.jump);
  const link = useRef<PadLink | null>(null);
  const [attempt, setAttempt] = useState({ number: 0, failures: 0 });
  const giveUp = attempt.failures >= MAX_LINK_FAILURES;
  const { code } = room;

  useEffect(() => {
    if (giveUp) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const mine = openPadLink({
      onOffer: (offer) => void sendOffer({ code, padId, offer }).catch(() => undefined),
      // A link that worked and dropped means the screen reloaded: start counting again.
      onDead: (wasUp) => {
        retry = setTimeout(
          () => setAttempt((a) => ({ number: a.number + 1, failures: wasUp ? 0 : a.failures + 1 })),
          LINK_RETRY_MS,
        );
      },
    });
    link.current = mine;
    return () => {
      clearTimeout(retry);
      mine?.close();
      link.current = null;
    };
  }, [attempt.number, giveUp, code, padId, sendOffer]);

  const answer = room.pad?.answer;
  useEffect(() => {
    if (answer) link.current?.accept(answer);
  }, [answer]);

  return useCallback(() => {
    if (link.current?.jump()) return;
    // Offline, the jump would queue up and land long after it was made.
    if (!convex.connectionState().isWebSocketConnected) return;
    void relay({ code, padId }).catch(() => undefined);
  }, [convex, relay, code, padId]);
}

/** The phone: asks to be the controller, then turns lifts into jumps. */
export function RealityPad({ room, onLeave, onShowHere }: {
  room: Room;
  onLeave: () => void;
  onShowHere: () => void;
}) {
  const pair = useMutation(api.reality.pair);
  const unpair = useMutation(api.reality.unpair);
  const [padId] = useState(randomId);
  const [wanted, setWanted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPad = room.pad?.id === padId;

  async function connect() {
    setError(null);
    setPending(true);
    play("submit");
    try {
      await askForMotion();
      await pair({ code: room.code, padId });
      setWanted(true);
    } catch (e) {
      setError(errorText(e));
      play("error");
    }
    setPending(false);
  }

  if (wanted && isPad) {
    return (
      <Controller
        room={room}
        padId={padId}
        onDisconnect={() => {
          setWanted(false);
          void unpair({ code: room.code, padId }).catch(() => undefined);
        }}
      />
    );
  }

  const replaced = wanted && !isPad;
  return (
    <div className="flex max-w-xl flex-col items-start gap-6">
      <PixelSprite name="stand" className="anim-hop w-24" />
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-extrabold tracking-[-0.03em]">
          {replaced ? "Another phone took over." : `Control ${room.isHost ? "your" : `${room.hostName}'s`} screen`}
        </h2>
        <p className="text-lg text-muted-foreground">
          {replaced
            ? "This one has stopped sending jumps."
            : "Hold your phone and lift it quickly to make the dino jump. Jumping yourself works too."}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" className="h-12 px-6 text-base" disabled={pending} onClick={() => void connect()}>
          <Smartphone />
          {replaced ? "Use this phone again" : "Use this phone"}
        </Button>
        {room.isHost ? (
          <Button size="lg" variant="outline" className="h-12 px-5 text-base" onClick={onShowHere}>
            <MonitorPlay />
            Show the game here
          </Button>
        ) : (
          <Button size="lg" variant="outline" className="h-12 px-5 text-base" onClick={onLeave}>
            Leave
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="anim-shake text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The controller itself, over the whole page so a flying phone can't press anything else. */
function Controller({ room, padId, onDisconnect }: { room: Room; padId: string; onDisconnect: () => void }) {
  const beat = useMutation(api.reality.beat);
  const sensitivity = useSyncExternalStore(subscribeSensitivity, readSensitivity, () => "medium" as const);
  const [hops, setHops] = useState(0);
  const send = useSendJump(room, padId);
  const { code } = room;

  function jump() {
    send();
    setHops((n) => n + 1);
    navigator.vibrate?.(25);
  }
  const works = useMotionJumps(sensitivity, jump);
  useWakeLock(true);
  useEffect(() => holdMusic(), []);

  useEffect(() => {
    const report = () => {
      if (document.visibilityState === "visible") void beat({ code, padId }).catch(() => undefined);
    };
    const timer = setInterval(report, PAD_BEAT_MS);
    document.addEventListener("visibilitychange", report);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", report);
    };
  }, [beat, code, padId]);

  // The page behind must not scroll under a tapping thumb.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const verb = works === false ? "Tap" : "Lift";
  const { phase, last } = room;
  const title = phase === "running" ? "Run!" : phase === "over" && last ? `Crashed at ${last.score}` : "Ready to run?";
  const hint =
    phase === "running"
      ? `${verb} to jump.`
      : phase === "over"
        ? `${last?.newBest ? "That's a new best. " : ""}${verb} to go again.`
        : `Watch the screen and ${verb.toLowerCase()} to start.`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Controller"
      className="fixed inset-0 z-40 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] select-none"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <p className="font-bold">
          Room <span className="tracking-[0.08em]">{code}</span>
        </p>
        <Button variant="outline" size="lg" onClick={onDisconnect}>
          <X />
          Disconnect
        </Button>
      </div>
      <button
        type="button"
        autoFocus
        aria-label="Jump"
        // Pointer down, not click: a click waits for the finger to lift.
        onPointerDown={jump}
        onKeyDown={(e) => {
          if (e.key !== " " && e.key !== "Enter" && e.key !== "ArrowUp") return;
          e.preventDefault();
          if (!e.repeat) jump();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="m-4 flex min-h-0 flex-1 touch-none flex-col items-center justify-center gap-6 rounded-3xl bg-card px-6 text-center shadow-[inset_0_0_0_1px_var(--border)] outline-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring"
      >
        <span key={hops} className={hops > 0 ? "anim-hop block text-[4rem]" : "block text-[4rem]"}>
          <PixelSprite name={phase === "over" ? "crashed" : "stand"} className="w-36" />
        </span>
        <span className="flex flex-col gap-1" aria-live="polite">
          <span className="text-4xl font-extrabold tracking-[-0.03em]">{title}</span>
          <span className="text-lg text-muted-foreground">{hint}</span>
        </span>
      </button>
      <div className="flex min-h-14 items-center justify-center gap-3 px-4 pb-5">
        {works === false ? (
          <p className="max-w-sm text-center text-sm text-muted-foreground">
            This device isn&apos;t sharing its motion sensor. If your browser asked and you said no, close this tab and
            open the link again.
          </p>
        ) : (
          <>
            <span id="sensitivity" className="text-sm text-muted-foreground">
              Sensitivity
            </span>
            <ToggleGroup
              variant="outline"
              aria-labelledby="sensitivity"
              value={[sensitivity]}
              onValueChange={(value) => {
                if (value[0]) saveSensitivity(value[0] as Sensitivity);
              }}
            >
              {SENSITIVITIES.map(({ value, label }) => (
                <ToggleGroupItem key={value} value={value} className="h-10 bg-card px-4">
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </>
        )}
      </div>
    </div>
  );
}
