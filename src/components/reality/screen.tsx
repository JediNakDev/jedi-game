"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Copy, Smartphone } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { PAD_TIMEOUT_MS } from "../../../convex/lib/reality";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { answerPadLink } from "@/lib/pad-link";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { DinoGame, type DinoGameHandle } from "./dino-game";
import { QrCode } from "./qr-code";

export type Room = NonNullable<FunctionReturnType<typeof api.reality.get>>;

/** Far enough back that it's an old phone, not a clock that's a little off. */
const LONG_GONE_MS = 60_000;

/** Whether the room's phone has been heard from lately. */
function usePadAlive(pad: Room["pad"]) {
  const heard = pad ? `${pad.id} ${pad.seenAt}` : null;
  const seenAt = pad?.seenAt ?? 0;
  const [silent, setSilent] = useState<string | null>(null);
  useEffect(() => {
    if (heard === null) return;
    // Counting from when the news arrived, so the two clocks don't have to agree.
    const wait = Date.now() - seenAt > LONG_GONE_MS ? 0 : PAD_TIMEOUT_MS;
    const timer = setTimeout(() => setSilent(heard), wait);
    return () => clearTimeout(timer);
  }, [heard, seenAt]);
  return heard !== null && silent !== heard;
}

/** Runs `onJump` for every jump the phone sends. Returns whether the direct connection is up. */
function usePadJumps(room: Room, onJump: () => void) {
  const sendAnswer = useMutation(api.reality.answer);
  const [upOffer, setUpOffer] = useState<string | null>(null);
  const jumped = useEffectEvent(onJump);
  const { code, pad } = room;

  const offerId = pad?.offer?.id;
  const offerSdp = pad?.offer?.sdp;
  useEffect(() => {
    if (!offerId || !offerSdp) return;
    const hangUp = answerPadLink(
      { id: offerId, sdp: offerSdp },
      {
        onAnswer: (answer) => void sendAnswer({ code, answer }).catch(() => undefined),
        onJump: () => jumped(),
        onChange: (up) => setUpOffer(up ? offerId : null),
      },
    );
    // Hanging up on the way out tells the phone at once to look for the next screen.
    window.addEventListener("pagehide", hangUp);
    return () => {
      window.removeEventListener("pagehide", hangUp);
      hangUp();
    };
  }, [code, offerId, offerSdp, sendAnswer]);

  // Jumps relayed by the server count up from zero for each phone.
  const padId = pad?.id;
  const jumps = pad?.jumps ?? 0;
  const seen = useRef<{ padId?: string; jumps: number } | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = { padId, jumps };
    if (before && before.padId === padId && jumps > before.jumps) jumped();
  }, [padId, jumps]);

  return offerId !== undefined && upOffer === offerId;
}

/** The big screen: the game, and how to pair a phone with it. */
export function RealityScreen({ room, controllerUrl }: { room: Room; controllerUrl: string }) {
  const game = useRef<DinoGameHandle>(null);
  const begin = useMutation(api.reality.begin);
  const finish = useMutation(api.reality.finish);
  const [error, setError] = useState<string | null>(null);
  const alive = usePadAlive(room.pad);
  const direct = usePadJumps(room, () => game.current?.jump("phone"));
  useWakeLock(true);

  const wasAlive = useRef(alive);
  useEffect(() => {
    if (alive && !wasAlive.current) play("join");
    wasAlive.current = alive;
  }, [alive]);

  return (
    <div className="flex flex-col gap-6">
      <DinoGame
        ref={game}
        run={room.run}
        seed={room.seed!}
        best={room.best}
        hint={
          alive
            ? { ready: "Lift your phone to start.", over: "Lift your phone to go again." }
            : { ready: "Pair a phone, press space or tap here.", over: "Press space or tap here to go again." }
        }
        onBegin={(run) => {
          setError(null);
          void begin({ code: room.code, run }).catch(() => undefined);
        }}
        onFinish={async (finished) => {
          try {
            await finish({ code: room.code, ...finished });
          } catch (e) {
            setError(errorText(e));
            throw e;
          }
        }}
      />
      {error ? (
        <p role="alert" className="anim-shake text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      {alive && room.pad ? (
        <div className="anim-sink flex items-center gap-4 rounded-2xl bg-card px-5 py-4 shadow-[inset_0_0_0_1px_var(--border)]">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-(--eq-green) text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)]">
            <Smartphone className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-bold break-words">{room.pad.name}&apos;s phone is the controller</p>
            <p className="text-sm text-muted-foreground">
              {direct
                ? "Connected directly to this screen."
                : "Connected through the server, so jumps may lag a little."}
            </p>
          </div>
        </div>
      ) : (
        <PairPhone code={room.code} url={controllerUrl} />
      )}
    </div>
  );
}

function PairPhone({ code, url }: { code: string; url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section
      aria-label="Pair your phone"
      className="anim-rise flex flex-col gap-5 rounded-2xl bg-card p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:flex-row sm:items-center sm:gap-7 sm:p-6"
    >
      <QrCode url={url} className="w-44 shrink-0 self-center overflow-hidden rounded-xl" />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="text-2xl font-extrabold tracking-tight">Make your phone the controller</h2>
        <p className="max-w-prose text-muted-foreground">
          Scan this with your phone&apos;s camera and sign in, with this account or any other. Or open Reality on your
          phone and enter <strong className="tracking-[0.12em] text-foreground">{code}</strong>.
        </p>
        <Button
          variant="outline"
          onClick={() => {
            navigator.clipboard.writeText(url).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Link copied" : "Copy controller link"}
        </Button>
      </div>
    </section>
  );
}
