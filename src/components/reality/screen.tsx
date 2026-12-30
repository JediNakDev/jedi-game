"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Copy } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { MAX_PLAYERS } from "../../../convex/lib/reality";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { answerPadLink } from "@/lib/pad-link";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { BowlingScreen } from "./bowling-screen";
import { DinoGame, type DinoGameHandle, type Player } from "./dino-game";
import { PlayerCard } from "./player-card";
import { QrCode } from "./qr-code";
import { PixelSprite } from "./sprites";
import { useAlivePads } from "./use-alive-pads";

export type Room = NonNullable<FunctionReturnType<typeof api.reality.get>>;

export type Pad = Room["pads"][number];

/** Runs `onJump` for every jump the phone sends. Returns whether the direct connection is up. */
function usePadJumps(code: string, pad: Pad, onJump: () => void) {
  const sendAnswer = useMutation(api.reality.answer);
  const [upOffer, setUpOffer] = useState<string | null>(null);
  const jumped = useEffectEvent(onJump);

  const padId = pad.id;
  const offerId = pad.offer?.id;
  const offerSdp = pad.offer?.sdp;
  useEffect(() => {
    if (!offerId || !offerSdp) return;
    const hangUp = answerPadLink(
      { id: offerId, sdp: offerSdp },
      {
        onAnswer: (answer) => void sendAnswer({ code, padId, answer }).catch(() => undefined),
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
  }, [code, padId, offerId, offerSdp, sendAnswer]);

  // Jumps relayed by the server count up from zero for each phone.
  const { jumps } = pad;
  const seen = useRef(jumps);
  useEffect(() => {
    const before = seen.current;
    seen.current = jumps;
    if (jumps > before) jumped();
  }, [jumps]);

  return offerId !== undefined && upOffer === offerId;
}

/** Names for the lanes. Players with the same name, or on the same account, get their color added. */
function laneNames(pads: Pad[]) {
  return pads.map((pad) =>
    pads.filter((p) => p.name === pad.name).length > 1 ? `${pad.name} (${pad.color})` : pad.name,
  );
}

/** The big screen: the game, who's playing, and how to pair a phone. */
export function RealityScreen({ room, controllerUrl }: { room: Room; controllerUrl: string }) {
  const max = MAX_PLAYERS[room.game];
  const pads = useAlivePads(room.pads).slice(0, max);
  const names = laneNames(pads);
  useWakeLock(true);

  const count = pads.length;
  const lastCount = useRef(count);
  useEffect(() => {
    if (count > lastCount.current) play("join");
    lastCount.current = count;
  }, [count]);

  const Game = room.game === "bowling" ? BowlingScreen : DinoScreen;
  return (
    <div className="flex flex-col gap-6">
      <Game room={room} pads={pads} names={names} />
      {count < max ? <PairPhone code={room.code} url={controllerUrl} first={count === 0} max={max} /> : null}
    </div>
  );
}

function DinoScreen({ room, pads, names }: { room: Room; pads: Pad[]; names: string[] }) {
  const game = useRef<DinoGameHandle>(null);
  const begin = useMutation(api.reality.begin);
  const finish = useMutation(api.reality.finish);
  const setPadState = useMutation(api.reality.setPadState);
  const abandon = useMutation(api.reality.abandon);
  const [error, setError] = useState<string | null>(null);
  const { code } = room;
  const count = pads.length;

  // Any round from before this screen opened is gone.
  useEffect(() => {
    void abandon({ code }).catch(() => undefined);
  }, [abandon, code]);

  const players: Player[] =
    count > 0
      ? pads.map((pad, i) => ({ id: pad.id, name: names[i], color: pad.color, best: pad.best }))
      : [{ id: null, name: room.hostName, color: "purple", best: room.hostBest }];
  const lineUp = "Everyone lift your phone to get ready.";
  const hint =
    count > 1
      ? { ready: lineUp, over: lineUp }
      : count === 1
        ? { ready: "Lift your phone to start.", over: "Lift your phone to go again." }
        : { ready: "Pair a phone, press space or tap here.", over: "Press space or tap here to go again." };
  const tellPad = (padId: string, state: "ready" | "out") =>
    void setPadState({ code, padId, state }).catch(() => undefined);

  return (
    <>
      <DinoGame
        ref={game}
        players={players}
        run={room.run}
        seed={room.seed!}
        hint={hint}
        onReady={(id) => tellPad(id, "ready")}
        onOut={(id) => tellPad(id, "out")}
        onBegin={(run, padIds) => {
          setError(null);
          void begin({ code, run, padIds }).catch(() => undefined);
        }}
        onFinish={async (run, runs) => {
          try {
            await finish({ code, run, runs });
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
      {count > 0 ? (
        <div className="flex flex-col gap-3">
          <ul aria-label="Players" className="grid gap-3 sm:grid-cols-3">
            {pads.map((pad, i) => (
              <DinoCard
                key={pad.id}
                code={code}
                pad={pad}
                name={names[i]}
                alone={count === 1}
                onJump={() => game.current?.jump(pad.id)}
              />
            ))}
          </ul>
          {count > 1 ? (
            <p className="text-sm text-muted-foreground">
              The round starts once everyone is ready. Press space or tap the game to start it now.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

const STATE_TEXT: Record<Pad["state"], string> = {
  idle: "Not ready yet",
  ready: "Ready",
  running: "Running",
  out: "Out",
};

function DinoCard({ code, pad, name, alone, onJump }: {
  code: string;
  pad: Pad;
  name: string;
  alone: boolean;
  onJump: () => void;
}) {
  const direct = usePadJumps(code, pad, onJump);
  return (
    <PlayerCard
      name={name}
      art={<PixelSprite name={pad.state === "out" ? "crashed" : "stand"} color={pad.color} className="w-11 shrink-0" />}
    >
      <p className="flex items-center gap-1 text-sm text-muted-foreground">
        {pad.state === "ready" ? <Check className="size-4 text-(--eq-green)" aria-hidden /> : null}
        {alone && pad.state === "idle" ? "Connected" : STATE_TEXT[pad.state]}
        {!alone || pad.wins > 0 ? ` · ${pad.wins} ${pad.wins === 1 ? "win" : "wins"}` : ""}
      </p>
      {direct ? null : <p className="text-sm text-muted-foreground">Through the server, may lag</p>}
    </PlayerCard>
  );
}

function PairPhone({ code, url, first, max }: { code: string; url: string; first: boolean; max: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <section
      aria-label="Pair your phone"
      className="anim-rise flex flex-col gap-5 rounded-2xl bg-card p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:flex-row sm:items-center sm:gap-7 sm:p-6"
    >
      <QrCode url={url} className="w-44 shrink-0 self-center overflow-hidden rounded-xl" />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="text-2xl font-extrabold tracking-tight">{first ? "Make your phone the controller" : "Add another player"}</h2>
        <p className="max-w-prose text-muted-foreground">
          Scan this with your phone&apos;s camera and sign in, with this account or any other. Or open the same game on your
          phone and enter <strong className="tracking-[0.12em] text-foreground">{code}</strong>. Up to {max} people can play at once, each with a phone.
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
