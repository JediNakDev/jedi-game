"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { newRoomCode } from "../../../convex/lib/rooms";
import type { PieceType } from "../../../convex/lib/chess";
import { GameBar } from "@/components/game-bar";
import { RoomLoader } from "@/components/room-loader";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { ChessLobby } from "./lobby";
import { PieceSvg } from "./pieces";
import { ChessRoom } from "./room";
import { RulesButton } from "./rules";
import { SettingsButton } from "./settings";
import { variantByKey, variantBySlug, type ClockSetting, type VariantKey } from "./variants";

const BASE = "/games/chess";
const LOADER_PIECES: PieceType[] = ["k", "q", "r", "b", "n", "p"];
const renderPiece = (type: string) => <PieceSvg color="w" type={type as PieceType} className="size-9 sm:size-10" />;

/**
 * Chess on one page, like Equation Guess:
 *   /games/chess          legacy link to the Classic lobby
 *   /games/chess/classic  choose a clock and create a room
 *   /games/chess/CODE     the room
 * Moving between them uses history.pushState, which Next.js syncs with usePathname.
 */
export function ChessApp() {
  const router = useRouter();
  const segment = usePathname().slice(BASE.length + 1).split("/")[0];
  const variant = variantBySlug(segment || "classic");
  const code = segment && !variant ? segment.toUpperCase() : null;
  const game = useQuery(api.chess.get, code ? { code } : "skip");
  const create = useMutation(api.chess.create);
  const join = useMutation(api.chess.join);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function go(to: string | null, replace = false) {
    const url = to ? `${BASE}/${to}` : BASE;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }

  async function enter(label: string, to: string, back: string | null, action: () => Promise<string>) {
    setError(null);
    setPending(label);
    play("submit");
    go(to);
    try {
      const actual = await action();
      if (actual !== to) go(actual, true);
    } catch (e) {
      setError(errorText(e));
      play("error");
      go(back, true);
    }
    setPending(null);
  }

  function createRoom(key: VariantKey, clock: ClockSetting) {
    const to = newRoomCode();
    void enter("Setting up the board", to, variantByKey(key).slug, () => create({ code: to, variant: key, ...clock }));
  }
  const joinRoom = (to: string) =>
    void enter(`Joining room ${to}`, to, segment || null, () => join({ code: to }).then(() => to));

  const current = variant ?? (game ? variantByKey(game.variant) : null);
  const home = () => code ? go(current?.slug ?? "classic") : router.push("/");
  const loader = (label: string) => <RoomLoader label={label} symbols={LOADER_PIECES} renderSymbol={renderPiece} />;

  return (
    <div className="flex flex-col gap-8">
      <GameBar title={current?.key === "classic" ? "Classic Chess" : current?.name ?? "Chess"} onHome={home}>
        {code && game && !pending ? <SettingsButton game={game} /> : null}
        <RulesButton />
      </GameBar>

      {pending ? (
        loader(pending)
      ) : variant ? (
        <ChessLobby
          key={variant.key}
          variant={variant}
          onCreate={(clock) => createRoom(variant.key, clock)}
          onJoin={joinRoom}
          error={error}
        />
      ) : game === undefined ? (
        loader(`Opening room ${code}`)
      ) : (
        <ChessRoom game={game} onLeave={home} onCreateRoom={createRoom} />
      )}
    </div>
  );
}
