"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { play } from "@/lib/sound";
import { newRoomCode } from "../../../convex/lib/eqGuess";
import { api } from "../../../convex/_generated/api";
import { EqGuessLobby, errorText } from "./lobby";
import { EqGuessRoom } from "./room";
import { RoomLoader } from "./room-loader";
import { RulesButton } from "./rules";
import { SettingsButton } from "./settings";

const BASE = "/games/eq-guess";

/**
 * The whole game on one page: the lobby at /games/eq-guess and a room at
 * /games/eq-guess/CODE. Moving between them uses history.pushState, which
 * Next.js syncs with usePathname, so no page has to load from the server.
 *
 * Entering a room switches the URL straight away, so the room's query starts
 * while the create or join mutation is still running. The loader stays up
 * until the mutation finishes; Convex has updated the room's query by then.
 */
export function EqGuessApp() {
  const code = usePathname().slice(BASE.length + 1).split("/")[0].toUpperCase() || null;
  const game = useQuery(api.eqGuess.get, code ? { code } : "skip");
  const create = useMutation(api.eqGuess.create);
  const join = useMutation(api.eqGuess.join);
  // Label for the loader while a create or join is running.
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function go(to: string | null, replace = false) {
    const url = to ? `${BASE}/${to}` : BASE;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }

  async function enter(label: string, to: string, action: () => Promise<string>) {
    setError(null);
    setPending(label);
    play("submit");
    go(to);
    try {
      const actual = await action();
      // The server picked another code: swap the URL without a new history entry.
      if (actual !== to) go(actual, true);
    } catch (e) {
      setError(errorText(e));
      play("error");
      go(null, true);
    }
    setPending(null);
  }

  function createRoom() {
    const to = newRoomCode();
    void enter("Setting up your room", to, () => create({ code: to }));
  }
  const joinRoom = (to: string) => void enter(`Joining room ${to}`, to, () => join({ code: to }).then(() => to));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-3 border-b pb-4">
        <h1 className="min-w-0 text-3xl leading-none font-extrabold tracking-[-0.035em] sm:text-5xl">
          <button
            type="button"
            onClick={() => go(null)}
            className="rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            Equation Guess
          </button>
        </h1>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {code && game && !pending ? <SettingsButton game={game} /> : null}
          <RulesButton />
        </div>
      </div>

      {pending ? (
        <RoomLoader label={pending} />
      ) : code === null ? (
        <EqGuessLobby onCreate={createRoom} onJoin={joinRoom} error={error} />
      ) : game === undefined ? (
        <RoomLoader label={`Opening room ${code}`} />
      ) : (
        <EqGuessRoom game={game} onLeave={() => go(null)} onCreateRoom={createRoom} />
      )}
    </div>
  );
}
