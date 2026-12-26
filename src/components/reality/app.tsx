"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { newRoomCode } from "../../../convex/lib/rooms";
import { GameBar } from "@/components/game-bar";
import { RoomLoader } from "@/components/room-loader";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { REALITY_GAMES, type RealityGame } from "./games";
import { RealityPad } from "./pad";
import { RulesButton } from "./rules";
import { RealityScreen } from "./screen";
import { RealityShelf } from "./shelf";
import { PixelSprite, type SpriteName } from "./sprites";

const BASE = "/games/reality";
const LOADER_SPRITES: SpriteName[] = ["small", "tall"];
const renderSprite = (name: string) => (
  <span className="grid size-9 place-items-center rounded-md bg-card">
    <PixelSprite name={name as SpriteName} className="h-7" />
  </span>
);

/**
 * Reality on one page:
 *   /games/reality              the shelf of motion games (or enter a code)
 *   /games/reality/CODE/screen  the big screen, for the room's creator
 *   /games/reality/CODE         the controller, which the QR code opens
 * The URL decides a device's part, because one account can be on both.
 */
export function RealityApp() {
  const [segment, part] = usePathname().slice(BASE.length + 1).split("/");
  const code = segment ? segment.toUpperCase() : null;
  const room = useQuery(api.reality.get, code ? { code } : "skip");
  const create = useMutation(api.reality.create);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isScreen = part === "screen" && room?.isHost;

  function go(to: string | null, replace = false) {
    const url = to ? `${BASE}/${to}` : BASE;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }

  async function openGame(game: RealityGame) {
    const to = newRoomCode();
    setError(null);
    setPending(REALITY_GAMES[game].loading);
    play("submit");
    go(`${to}/screen`);
    try {
      const actual = await create({ code: to, game });
      if (actual !== to) go(`${actual}/screen`, true);
    } catch (e) {
      setError(errorText(e));
      play("error");
      go(null, true);
    }
    setPending(null);
  }

  const loader = (label: string) => <RoomLoader label={label} symbols={LOADER_SPRITES} renderSymbol={renderSprite} />;

  return (
    <div className="flex flex-col gap-8">
      <GameBar title="Reality" onHome={() => go(null)} crumb={room ? REALITY_GAMES[room.game].name : undefined}>
        <RulesButton game={room?.game} />
      </GameBar>

      {pending ? (
        loader(pending)
      ) : code === null ? (
        <RealityShelf
          onPick={(game) => void openGame(game)}
          onJoin={(to) => {
            setError(null);
            play("submit");
            go(to);
          }}
          error={error}
        />
      ) : room === undefined ? (
        loader(`Opening room ${code}`)
      ) : room === null ? (
        <div className="flex flex-col items-start gap-4">
          <h2 className="text-3xl font-extrabold tracking-[-0.03em]">No room with the code {code}.</h2>
          <p className="text-lg text-muted-foreground">Check the code on the big screen and enter it again.</p>
          <Button size="lg" className="h-12 px-6 text-base" onClick={() => go(null)}>
            Back to Reality
          </Button>
        </div>
      ) : isScreen ? (
        <RealityScreen key={room.code} room={room} controllerUrl={`${window.location.origin}${BASE}/${room.code}`} />
      ) : (
        <RealityPad
          key={room.code}
          room={room}
          onLeave={() => go(null)}
          onShowHere={() => go(`${room.code}/screen`)}
        />
      )}
    </div>
  );
}
