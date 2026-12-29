"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CircleHelp, MonitorPlay, Smartphone } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { isRoomCode } from "../../../convex/lib/rooms";
import { MIN_PLAYERS, MAX_PLAYERS, roles } from "../../../convex/lib/hotelMurder";
import { GameBar } from "@/components/game-bar";
import { RoomLoader } from "@/components/room-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAction } from "./use-action";
import { holdMusic } from "@/lib/music";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { Hotel } from "./hotel";
import { Waiting } from "./waiting";
import { Game } from "./game";

const base = "/games/hotel-murder";
const symbols = [..."HOTEL"];
export type Room = NonNullable<FunctionReturnType<typeof api.hotelMurder.get>>;

function go(path = "") {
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

export function HotelMurderApp() {
  const [segment, part] = usePathname()
    .slice(base.length + 1)
    .split("/");
  const code = segment.toUpperCase();
  return (
    <div className="flex flex-col gap-5 sm:gap-8">
      <GameBar title="Hotel Murder" onHome={() => go()}>
        <Rules />
      </GameBar>
      {code ? <RoomView key={code + part} code={code} screen={part === "screen"} /> : <Lobby />}
    </div>
  );
}

function Lobby() {
  const create = useMutation(api.hotelMurder.create);
  const { run, busy, alert } = useAction();
  const [code, setCode] = useState("");
  return (
    <div className="grid items-center gap-6 md:grid-cols-2 md:gap-12">
      <div className="overflow-hidden rounded-3xl bg-(--hotel-night) text-(--hotel-paper)">
        <h2 className="px-6 pt-7 text-center text-3xl font-extrabold tracking-tight sm:pt-10 sm:text-5xl">
          One guest is a killer.
        </h2>
        <Hotel className="mx-auto w-4/5 sm:w-full" />
      </div>
      <div className="flex flex-col gap-5">
        <p className="text-lg leading-snug sm:text-2xl">
          Gather {MIN_PLAYERS}–{MAX_PLAYERS} players. Open the hotel on a shared screen and give everyone a phone,
          including the host if they want to play.
        </p>
        <Button
          className="h-14 text-lg"
          disabled={busy}
          onClick={() =>
            run(async () => {
              play("submit");
              const room = await create({});
              go(`${room}/screen`);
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
            if (isRoomCode(code)) go(code);
          }}
        >
          <label htmlFor="code" className="flex items-center gap-2 text-lg font-bold">
            <Smartphone size={20} />
            Join on your phone
          </label>
          <div className="flex gap-2">
            <Input
              id="code"
              aria-label="Hotel code"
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

function RoomView({ code, screen }: { code: string; screen: boolean }) {
  const [token] = useState(() => (screen || typeof window === "undefined" ? undefined : phoneToken()));
  const room = useQuery(api.hotelMurder.get, { code, token });
  useWakeLock(true);
  useEffect(() => {
    if (!screen) return holdMusic();
  }, [screen]);
  if (room === undefined) return <RoomLoader symbols={symbols} label="Opening the hotel" />;
  if (!room || (screen && !room.isHost))
    return (
      <div className="space-y-4">
        <p className="text-xl">
          {room ? "Only the host can open this screen." : "No hotel with that code. Check the host screen."}
        </p>
        <Button onClick={() => go(room ? code : "")}>{room ? "Open phone view" : "Back to Hotel Murder"}</Button>
      </div>
    );
  return room.phase === "waiting" ? (
    <Waiting room={room} token={token} url={`${window.location.origin}${base}/${code}`} exit={() => go()} />
  ) : (
    <Game room={room} token={token} />
  );
}

function Rules() {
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
        <p>
          Keep your role and room secret. Every night, everyone still in the game chooses a room on their phone.
          There’s one of each special role. Everyone else is a guest.
        </p>
        {Object.entries(roles).map(([name, role]) => (
          <p key={name}>
            <strong>{name}.</strong> {role.hint}
          </p>
        ))}
        <p>
          By day, discuss the clues out loud. Vote on your phone to evict someone. Most votes wins. A tie evicts
          nobody. Once out, stay quiet.
        </p>
        <p>
          Choices are final. Each phase ends when everyone locks in or time runs out. Missing a turn skips your
          action.
        </p>
        <p>
          Evict the murderer to win as a team. The murderer wins by reaching the last two or surviving the final
          vote. There’s one day for every two players, rounded up.
        </p>
      </DialogContent>
    </Dialog>
  );
}
