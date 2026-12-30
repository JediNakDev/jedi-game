"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CircleHelp, MonitorPlay, Smartphone } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { isRoomCode } from "../../../convex/lib/rooms";
import { MAX_PLAYERS, roles } from "../../../convex/lib/hotelMurder";
import { GameBar } from "@/components/game-bar";
import { RoomLoader } from "@/components/room-loader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAction } from "./use-action";
import { holdMusic } from "@/lib/music";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { Hotel } from "./hotel";
import { Waiting } from "./waiting";
import { Game } from "./game";

import { games, type PartyGame } from "../../../convex/lib/party";
import { PartyMatch, PartyRules, PartyArt } from "./party";

type Props = { game: PartyGame };

export type Room = NonNullable<FunctionReturnType<typeof api.hotelMurder.get>>;

function go(game: PartyGame, path = "") {
  const base = "/games/" + game;
  window.history.pushState(null, "", path ? `${base}/${path}` : base);
}

function phoneToken() {
  const key = "hotel-phone";
  const token = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
    n.toString(16).padStart(8, "0"),
  ).join("");
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    localStorage.setItem(key, token);
  } catch {
    // With storage disabled, this phone can still play until the page reloads.
  }
  return token;
}

export function PartyApp({ game }: Props) {
  const base = "/games/" + game;
  const [segment, part] = usePathname()
    .slice(base.length + 1)
    .split("/");
  const code = segment.toUpperCase();
  return (
    <div className="flex flex-col gap-5 sm:gap-8">
      <GameBar title={games[game].title} onHome={() => go(game)}>
        <Rules game={game} />
      </GameBar>
      {code ? (
        <RoomView game={game} key={game + code + part} code={code} screen={part === "screen"} />
      ) : (
        <Lobby game={game} />
      )}
    </div>
  );
}

function Lobby({ game }: Props) {
  const info = games[game];
  const create = useMutation(api.hotelMurder.create);
  const { run, busy, alert } = useAction();
  const [code, setCode] = useState("");
  return (
    <div className="grid items-center gap-6 md:grid-cols-2 md:gap-12">
      <div
        className="overflow-hidden rounded-3xl text-(--hotel-paper)"
        style={{
          background:
            game === "werewolf"
              ? "var(--wolf-sky)"
              : game === "velvet-coup"
                ? "var(--court-plum)"
                : "var(--hotel-night)",
        }}
      >
        <h2 className="px-6 pt-7 text-center text-3xl font-extrabold tracking-tight sm:pt-10 sm:text-5xl">
          {info.headline}
        </h2>
        {game === "hotel-murder" ? (
          <Hotel className="mx-auto w-4/5 sm:w-full" />
        ) : (
          <PartyArt wolf={game === "werewolf"} />
        )}
      </div>
      <div className="flex flex-col gap-5">
        <p className="text-lg leading-snug sm:text-2xl">
          Gather {info.min}–{MAX_PLAYERS} players around one shared screen. Everyone plays on their own phone,
          including the host if they join.
        </p>
        <Button
          className="h-14 text-lg"
          disabled={busy}
          onClick={() =>
            run(async () => {
              play("submit");
              const room = await create({ game });
              go(game, `${room}/screen`);
            })
          }
        >
          <MonitorPlay />
          {busy ? "Opening…" : "Host on this screen"}
        </Button>
        {alert}
        <form
          className="grid gap-3 border-t pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (isRoomCode(code)) go(game, code);
          }}
        >
          <label htmlFor="code" className="flex items-center gap-2 text-lg font-bold">
            <Smartphone size={20} />
            Join on your phone
          </label>
          <div className="flex gap-2">
            <Input
              id="code"
              aria-label="Room code"
              className="h-12 bg-card font-bold tracking-widest md:text-lg"
              placeholder="Room code"
              autoComplete="off"
              maxLength={5}
              value={code}
              onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
            />
            <Button type="submit" disabled={!isRoomCode(code) || busy} className="h-12 px-6 text-base">
              Join
            </Button>
          </div>
          {code.length === 5 && !isRoomCode(code) && (
            <p role="alert">Check the code. It never uses I, O, 1 or 0.</p>
          )}
        </form>
      </div>
    </div>
  );
}

function RoomView({ code, screen, game }: Props & { code: string; screen: boolean }) {
  const base = "/games/" + game;
  const [token] = useState(() => (screen || typeof window === "undefined" ? undefined : phoneToken()));
  const room = useQuery(api.hotelMurder.get, { code, token });
  useWakeLock(true);
  useEffect(() => {
    if (!screen) return holdMusic();
  }, [screen]);
  if (room === undefined)
    return <RoomLoader symbols={[...games[game].title.replaceAll(" ", "")]} label="Opening the room" />;
  if (room && room.game !== game)
    return (
      <Link className={buttonVariants()} href={"/games/" + room.game + "/" + code}>
        Open {games[room.game].title}
      </Link>
    );
  if (!room || (screen && !room.isHost))
    return (
      <div className="space-y-4">
        <p className="text-xl">
          {room ? "Only the host can open this screen." : "No room with that code. Check the host screen."}
        </p>
        <Button onClick={() => go(game, room ? code : "")}>
          {room ? "Open phone view" : `Back to ${games[game].title}`}
        </Button>
      </div>
    );
  return room.phase === "waiting" ? (
    <Waiting room={room} token={token} url={`${window.location.origin}${base}/${code}`} exit={() => go(game)} />
  ) : room.party ? (
    <PartyMatch room={room} party={room.party} token={token} />
  ) : (
    <Game room={room} token={token} />
  );
}

function Rules({ game }: Props) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="How to play" />}>
        <CircleHelp />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto text-base sm:max-w-lg">
        <DialogTitle className="text-2xl">How to play</DialogTitle>
        <DialogDescription>
          Scan the host’s QR code. Use one account per phone. Guest accounts work too.
        </DialogDescription>
        {game !== "hotel-murder" ? (
          <PartyRules wolf={game === "werewolf"} />
        ) : (
          <>
            <p>
              Keep your role and room secret. Each floor has three rooms and one guest. Every night, choose
              a lit room on your phone. There’s one of each special role. Everyone else is a guest.
            </p>
            {Object.entries(roles).map(([name, role]) => (
              <p key={name}>
                <strong>{name}.</strong> {role.hint}
              </p>
            ))}
            <p>
              By day, discuss the clues out loud. Vote on your phone to evict someone. Most votes wins. A tie
              evicts nobody. Once out, stay quiet.
            </p>
            <p>
              Choices are final. Each phase ends when everyone locks in or time runs out. Missing a turn skips your
              action.
            </p>
            <p>
              Evict the murderer to win as a team. The murderer wins by reaching the last two or surviving the
              final vote. There’s one day for every two players, rounded up.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
