"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { MonitorPlay, Smartphone } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { isRoomCode } from "../../../convex/lib/rooms";
import { GameBar } from "@/components/game-bar";
import { RoomLoader } from "@/components/room-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "../hotel-murder/use-action";
import { holdMusic } from "@/lib/music";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { Rules } from "./rules";
import { Waiting } from "./waiting";
import { Screen } from "./screen";
import { Phone } from "./phone";

export type Room = NonNullable<FunctionReturnType<typeof api.gemGuild.get>>;

function go(path = "") { window.history.pushState(null, "", path ? `/games/gem-guild/${path}` : "/games/gem-guild"); }
function phoneToken() {
  const key = "gem-guild-phone";
  const token = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, "0")).join("");
  try { const saved = localStorage.getItem(key); if (saved) return saved; localStorage.setItem(key, token); } catch {}
  return token;
}

export function GemGuildApp() {
  const [segment, part] = usePathname().slice("/games/gem-guild".length + 1).split("/");
  const code = segment.toUpperCase();
  return (
    <div className="flex flex-col gap-5 sm:gap-8">
      <GameBar title="Gem Guild" onHome={() => go()}><Rules /></GameBar>
      {code ? <RoomView key={code + part} code={code} screen={part === "screen"} /> : <Lobby />}
    </div>
  );
}

function Lobby() {
  const create = useMutation(api.gemGuild.create);
  const { run, busy, alert } = useAction();
  const [code, setCode] = useState("");
  return (
    <div className="grid items-center gap-6 md:grid-cols-2 md:gap-12">
      <div className="rounded-3xl bg-card p-6 text-center">
        <h2 className="text-3xl font-extrabold sm:text-5xl">Gem Guild</h2>
        <p className="mt-3 text-lg">Trade gems, buy cards and win patrons. Play to 15 points, or choose your target in game settings.</p>
      </div>
      <div className="flex flex-col gap-5">
        <p className="text-lg leading-snug sm:text-2xl">Gather 2–4 players around one shared screen. Everyone plays on their own phone.</p>
        <Button className="h-14 text-lg" disabled={busy} onClick={() => run(async () => { play("submit"); const room = await create({}); go(`${room}/screen`); })}>
          <MonitorPlay />{busy ? "Opening…" : "Host on this screen"}
        </Button>
        {alert}
        <form className="grid gap-3 border-t pt-5" onSubmit={(e) => { e.preventDefault(); if (isRoomCode(code)) go(code); }}>
          <label htmlFor="code" className="flex items-center gap-2 text-lg font-bold"><Smartphone size={20} />Join on your phone</label>
          <div className="flex gap-2">
            <Input id="code" aria-label="Room code" className="h-12 bg-card font-bold tracking-widest md:text-lg" placeholder="Room code" autoComplete="off" maxLength={5} value={code} onChange={(e) => setCode(e.target.value.trim().toUpperCase())} />
            <Button type="submit" disabled={!isRoomCode(code) || busy} className="h-12 px-6 text-base">Join</Button>
          </div>
          {code.length === 5 && !isRoomCode(code) && <p role="alert">Check the code. It never uses I, O, 1 or 0.</p>}
        </form>
      </div>
    </div>
  );
}

function RoomView({ code, screen }: { code: string; screen: boolean }) {
  const [token] = useState(() => (screen || typeof window === "undefined" ? undefined : phoneToken()));
  const room = useQuery(api.gemGuild.get, { code, token });
  useWakeLock(true);
  useEffect(() => { if (!screen) return holdMusic(); }, [screen]);
  if (room === undefined) return <RoomLoader symbols={["◆", "●", "▲", "★", "♥"]} label="Opening the room" />;
  if (!room || (screen && !room.isHost)) return (
    <div className="space-y-4">
      <p className="text-xl">{room ? "Only the host can open this screen." : "No room with that code. Check the host screen."}</p>
      <Button onClick={() => go(room ? code : "")}>{room ? "Open phone view" : "Back to Gem Guild"}</Button>
    </div>
  );
  if (room.phase === "waiting") return <Waiting room={room} token={token} url={`${window.location.origin}/games/gem-guild/${code}`} exit={() => go()} />;
  if (screen) return <Screen room={room} />;
  return <Phone room={room} token={token!} />;
}
