"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { useConvex, useMutation } from "convex/react";
import { MonitorPlay, Smartphone, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { DINO_COLORS, MAX_PLAYERS, PAD_BEAT_MS, type DinoColor } from "../../../convex/lib/reality";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errorText } from "@/lib/errors";
import { JumpDetector, type Sensitivity, type Vector } from "@/lib/jump-detector";
import { holdMusic } from "@/lib/music";
import { openPadLink, randomId, type PadLink } from "@/lib/pad-link";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { cn } from "@/lib/utils";
import type { Room } from "./screen";
import { PixelSprite } from "./sprites";
import { useAlivePads } from "./use-alive-pads";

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

const PAD_ID_KEY = "reality-pad";
const COLOR_KEY = "reality-color";

/** This tab's id. It outlives a reload, so the phone gets its place back instead of a second dino. */
function readPadId() {
  try {
    const saved = sessionStorage.getItem(PAD_ID_KEY);
    if (saved) return saved;
    const id = randomId();
    sessionStorage.setItem(PAD_ID_KEY, id);
    return id;
  } catch {
    return randomId();
  }
}

/** The color this phone picked last time. */
function readColor(): DinoColor | null {
  try {
    const saved = localStorage.getItem(COLOR_KEY);
    return DINO_COLORS.find((c) => c === saved) ?? null;
  } catch {
    return null;
  }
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

  const answer = room.pads.find((pad) => pad.id === padId)?.answer;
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

/** The phone: picks a dino, asks to be a controller, then turns lifts into jumps. */
export function RealityPad({ room, onLeave, onShowHere }: {
  room: Room;
  onLeave: () => void;
  onShowHere: () => void;
}) {
  const pair = useMutation(api.reality.pair);
  const unpair = useMutation(api.reality.unpair);
  const [padId] = useState(readPadId);
  const [picked, setPicked] = useState(readColor);
  const [wanted, setWanted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paired = room.pads.some((pad) => pad.id === padId);
  const others = useAlivePads(room.pads).filter((pad) => pad.id !== padId);
  const ownerOf = (color: DinoColor) => others.find((pad) => pad.color === color)?.name;
  const color = picked && !ownerOf(picked) ? picked : DINO_COLORS.find((c) => !ownerOf(c))!;
  const full = others.length >= MAX_PLAYERS;

  async function connect() {
    setError(null);
    setPending(true);
    play("submit");
    try {
      await askForMotion();
      await pair({ code: room.code, padId, color });
      setWanted(true);
    } catch (e) {
      setError(errorText(e));
      play("error");
    }
    setPending(false);
  }

  if (wanted && paired) {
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

  return (
    <div className="flex max-w-xl flex-col items-start gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-extrabold tracking-[-0.03em]">
          {wanted ? "You lost your place." : `Join ${room.isHost ? "your" : `${room.hostName}'s`} screen`}
        </h2>
        <p className="text-lg text-muted-foreground">
          {wanted
            ? "This phone was away too long. Join again to keep playing."
            : "Pick your dino, then lift your phone quickly to make it jump. Jumping yourself works too."}
        </p>
      </div>
      <div role="radiogroup" aria-label="Dino color" className="grid w-full grid-cols-3 gap-2 sm:gap-3">
        {DINO_COLORS.map((c) => {
          const owner = ownerOf(c);
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === color}
              aria-label={owner ? `${c}, taken by ${owner}` : c}
              disabled={owner !== undefined || pending}
              onClick={() => {
                play("tap");
                setPicked(c);
                try {
                  localStorage.setItem(COLOR_KEY, c);
                } catch {
                  // Storage blocked: the choice lasts until the page reloads.
                }
              }}
              className={cn(
                "flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-card px-2 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring",
                c === color
                  ? "shadow-[inset_0_0_0_3px_var(--foreground)]"
                  : "shadow-[inset_0_0_0_1px_var(--border)]",
                owner && "opacity-45",
              )}
            >
              <PixelSprite
                key={c === color ? "picked" : "not"}
                name="stand"
                color={c}
                className={cn("w-12", c === color && "anim-pop")}
              />
              <span className={cn("max-w-full truncate text-sm font-medium", !owner && "capitalize")}>{owner ?? c}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" className="h-12 px-6 text-base" disabled={pending || full} onClick={() => void connect()}>
          <Smartphone />
          {wanted ? "Join again" : "Use this phone"}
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
      {full ? (
        <p className="text-muted-foreground">
          This screen already has {MAX_PLAYERS} players. You can join when someone leaves.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="anim-shake text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const PLACES = ["", "1st", "2nd", "3rd"];

/** What the phone says, given the round and this player's part in it. */
function controllerText(room: Room, padId: string, verb: string) {
  const { state } = room.pads.find((pad) => pad.id === padId)!;
  if (room.phase === "running") {
    if (state === "running") return { title: "Run!", hint: `${verb} to jump.` };
    return state === "out"
      ? { title: "You're out!", hint: "Watch the others on the screen." }
      : { title: "Round in progress", hint: "You're in the next one." };
  }
  if (state === "ready") return { title: "You're ready", hint: "Waiting for the others." };

  const mine = room.phase === "over" ? room.results.find((r) => r.padId === padId) : undefined;
  if (!mine) return { title: "Ready to run?", hint: `Watch the screen and ${verb.toLowerCase()} to start.` };
  const best = mine.newBest ? "That's a new best. " : "";
  const again = `${best}${verb} to go again.`;
  if (room.results.length === 1) return { title: `Crashed at ${mine.score}`, hint: again };
  const tied = room.results.filter((r) => r.place === mine.place).length > 1;
  const title = tied ? `Tied for ${PLACES[mine.place]}` : mine.place === 1 ? "You won!" : `${PLACES[mine.place]} place`;
  return { title, hint: `You scored ${mine.score}. ${again}` };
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
  const { title, hint } = controllerText(room, padId, verb);
  const { color, state } = room.pads.find((pad) => pad.id === padId)!;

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
          <PixelSprite name={state === "out" ? "crashed" : "stand"} color={color} className="w-36" />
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
