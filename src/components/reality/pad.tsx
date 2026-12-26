"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useConvex, useMutation } from "convex/react";
import { MonitorPlay, Smartphone } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { PLAYER_COLORS, MAX_PLAYERS, type PlayerColor } from "../../../convex/lib/reality";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errorText } from "@/lib/errors";
import { JumpDetector, type Sensitivity } from "@/lib/jump-detector";
import { openPadLink, randomId, type PadLink } from "@/lib/pad-link";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { BowlingBall } from "./bowling-art";
import { BowlingController } from "./bowling-pad";
import { ControllerShell } from "./controller-shell";
import { REALITY_GAMES } from "./games";
import { resultText } from "./result-text";
import type { Room } from "./screen";
import { PixelSprite } from "./sprites";
import { useAlivePads } from "./use-alive-pads";
import { askForMotion, useMotion } from "./use-motion";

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
function readColor(): PlayerColor | null {
  try {
    const saved = localStorage.getItem(COLOR_KEY);
    return PLAYER_COLORS.find((c) => c === saved) ?? null;
  } catch {
    return null;
  }
}

/** Failed tries at a direct connection in a row before settling for the server. */
const MAX_LINK_FAILURES = 4;
const LINK_RETRY_MS = 1000;

/** Calls `onJump` when the phone is lifted. Returns whether its sensor works, or null before that's known. */
function useMotionJumps(sensitivity: Sensitivity, onJump: () => void) {
  const detector = useMemo(() => new JumpDetector(sensitivity), [sensitivity]);
  return useMotion((sample) => {
    if (detector.add(sample)) onJump();
  });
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
  const ownerOf = (color: PlayerColor) => others.find((pad) => pad.color === color)?.name;
  const color = picked && !ownerOf(picked) ? picked : PLAYER_COLORS.find((c) => !ownerOf(c))!;
  const full = others.length >= MAX_PLAYERS[room.game];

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

  const { pick, how } = REALITY_GAMES[room.game];
  const Controller = room.game === "bowling" ? BowlingController : DinoController;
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
            : how}
        </p>
      </div>
      <div role="radiogroup" aria-label={pick} className="grid w-full grid-cols-3 gap-2 sm:gap-3">
        {PLAYER_COLORS.map((c) => {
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
              <span key={c === color ? "picked" : "not"} className={cn("w-12", c === color && "anim-pop")}>
                {room.game === "bowling" ? <BowlingBall color={c} /> : <PixelSprite name="stand" color={c} />}
              </span>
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
          This screen already has {MAX_PLAYERS[room.game]} players. You can join when someone leaves.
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

  const result = room.phase === "over" ? resultText(room, padId) : null;
  if (!result) return { title: "Ready to run?", hint: `Watch the screen and ${verb.toLowerCase()} to start.` };
  return { title: result.title, hint: `${result.hint} ${verb} to go again.` };
}

/** Dino Run's controller: lift the phone to jump. */
function DinoController({ room, padId, onDisconnect }: { room: Room; padId: string; onDisconnect: () => void }) {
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
  const verb = works === false ? "Tap" : "Lift";
  const { title, hint } = controllerText(room, padId, verb);
  const { color, state } = room.pads.find((pad) => pad.id === padId)!;

  return (
    <ControllerShell code={code} padId={padId} onDisconnect={onDisconnect}>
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
    </ControllerShell>
  );
}
