"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { newRoomCode } from "../../../convex/lib/rooms";
import { GameBar } from "@/components/game-bar";
import { RoomLoader } from "@/components/room-loader";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { REALITY_GAMES, type RealityGame } from "./games";
import { RealityPad } from "./pad";
import { RulesButton } from "./rules";
import { RealityScreen } from "./screen";
import { RealityLobby } from "./lobby";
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
 *   /games/reality              enter a controller code (legacy link)
 *   /games/reality/<game>       start on this screen or connect a phone
 *   /games/reality/CODE/screen  the big screen, for the room's creator
 *   /games/reality/CODE         the controller, which the QR code opens
 * The URL decides a device's part, because one account can be on both.
 */
export function RealityApp() {
  const router = useRouter();
  const [segment, part] = usePathname().slice(BASE.length + 1).split("/");
  const lobby = segment === "dino-run" || segment === "bowling" ? segment : undefined;
  const code = segment && !lobby ? segment.toUpperCase() : null;
  const room = useQuery(api.reality.get, code ? { code } : "skip");
  const create = useMutation(api.reality.create);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isScreen = part === "screen" && room?.isHost;

  const game = lobby ?? room?.game;
  const home = () => room ? go(room.game) : router.push("/");

  function go(to: string, replace = false) {
    const url = `${BASE}/${to}`;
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
      go(game, true);
    }
    setPending(null);
  }

  const loader = (label: string) => <RoomLoader label={label} symbols={LOADER_SPRITES} renderSymbol={renderSprite} />;

  return (
    <div className="flex flex-col gap-8">
      <GameBar title={game ? REALITY_GAMES[game].name : "Controller"} onHome={home}>
        <RulesButton game={game} />
      </GameBar>

      {pending ? (
        loader(pending)
      ) : !code || room === null ? (
        <RealityLobby
          key={segment}
          game={lobby}
          onHost={openGame}
          onJoin={(to) => {
            setError(null);
            play("submit");
            go(to);
          }}
          error={code ? `No room with the code ${code}. Check the big screen and try again.` : error}
        />
      ) : room === undefined ? (
        loader(`Opening room ${code}`)
      ) : isScreen ? (
        <RealityScreen key={room.code} room={room} controllerUrl={`${window.location.origin}${BASE}/${room.code}`} />
      ) : (
        <RealityPad
          key={room.code}
          room={room}
          onLeave={home}
          onShowHere={() => go(`${room.code}/screen`)}
        />
      )}
    </div>
  );
}
