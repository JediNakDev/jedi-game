import { useState } from "react";
import { useMutation } from "convex/react";
import { KeyRound, Timer, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { MAX_PLAYERS, MAX_SECONDS, MIN_SECONDS } from "../../../convex/lib/hotelMurder";
import { games } from "../../../convex/lib/party";
import { QrCode } from "@/components/reality/qr-code";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { play } from "@/lib/sound";
import type { Room } from "./app";
import { useAction } from "./use-action";

export function Waiting({
  room,
  token,
  url,
  exit,
}: {
  room: Room;
  token?: string;
  url: string;
  exit: () => void;
}) {
  const { code, roster, seat } = room;
  const { run, busy, alert } = useAction();
  const join = useMutation(api.hotelMurder.join);
  const leave = useMutation(api.hotelMurder.leave);
  const start = useMutation(api.hotelMurder.start);
  const [name, setName] = useState("");
  const full = roster.length >= MAX_PLAYERS;
  const info = games[room.game];
  const hotel = room.game === "hotel-murder";
  const need = info.min - roster.length;
  const limits = `${info.first} ${room.nightSeconds}s · ${info.second} ${room.daySeconds}s`;
  if (token && seat < 0)
    return (
      <form
        className="mx-auto grid w-full max-w-sm gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await join({ code, token, name });
            play("join");
          });
        }}
      >
        <KeyRound className="size-10 text-(--hotel-rose)" />
        <h2 className="text-3xl font-bold">Check in to {code}</h2>
        {full ? (
          <p>This room is full.</p>
        ) : (
          <>
            <label htmlFor="name">What should the other players call you?</label>
            <Input
              autoComplete="off"
              id="name"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={18}
              className="h-12 bg-card"
            />
            <Button type="submit" className="h-12 text-base" disabled={busy || !name.trim()}>
              Check in
            </Button>
          </>
        )}
        {alert}
      </form>
    );
  return (
    <div className={token ? "mx-auto w-full max-w-md" : "grid items-start gap-6 md:grid-cols-[2fr_3fr] md:gap-10"}>
      {!token && (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-(--hotel-night) p-6 text-center text-(--hotel-paper)">
          <h2 className="text-2xl font-bold">Scan to check in</h2>
          <QrCode url={url} className="w-full max-w-52 rounded-xl lg:max-w-64" />
          <strong className="text-5xl tracking-widest text-(--hotel-brass)">{code}</strong>
          <p>Or enter this code in {info.title} on your phone.</p>
        </div>
      )}
      <div className="grid gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight">
          {token ? "You’re checked in" : `${hotel ? "Guest list" : "Players"} · ${roster.length}/${MAX_PLAYERS}`}
        </h2>
        {token && (
          <p>
            Keep this page open. Your {hotel ? "role and room" : "private card"} will appear here when the host
            starts.
          </p>
        )}
        {roster.length === 0 && <p>Everyone plays on a phone. The host can scan in too.</p>}
        <ul className="grid gap-x-5 sm:grid-cols-2">
          {roster.map(({ name }, i) => (
            <li key={name} className="flex min-h-12 items-center justify-between gap-1 border-b font-bold">
              <span className="wrap-anywhere">
                {name}
                {i === seat && " (you)"}
              </span>
              {!token && (
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  aria-label={`Remove ${name}`}
                  onClick={() => run(() => leave({ code, name }))}
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground">{limits}</p>
        {token ? (
          <Button
            variant="outline"
            className="h-12"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await leave({ code, name: roster[seat].name });
                exit();
              })
            }
          >
            Leave {hotel ? "hotel" : "room"}
          </Button>
        ) : (
          <>
            <Settings room={room} />
            <Button
              className="h-14 text-lg"
              disabled={busy || need > 0}
              onClick={() =>
                run(async () => {
                  await start({ code });
                  play("start");
                })
              }
            >
              {need > 0 ? `Waiting for ${need} more` : "Start game"}
            </Button>
          </>
        )}
        {alert}
      </div>
    </div>
  );
}

function Settings({ room }: { room: Room }) {
  const [open, setOpen] = useState(false);
  const settings = useMutation(api.hotelMurder.settings);
  const { run, busy, alert } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-12 text-base" />}>
        <Timer />
        Set time limits
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Time limits</DialogTitle>
        <DialogDescription>
          Choose {MIN_SECONDS}–{MAX_SECONDS} seconds per phase. Each phase ends early if everyone locks in.
        </DialogDescription>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void run(async () => {
              await settings({
                code: room.code,
                nightSeconds: Number(data.get("night")),
                daySeconds: Number(data.get("day")),
              });
              setOpen(false);
            });
          }}
        >
          {(["night", "day"] as const).map((phase) => (
            <label key={phase} className="grid gap-1 font-semibold">
              {phase === "night" ? games[room.game].first : games[room.game].second} (seconds)
              <Input
                name={phase}
                type="number"
                className="h-11"
                min={MIN_SECONDS}
                max={MAX_SECONDS}
                required
                defaultValue={phase === "night" ? room.nightSeconds : room.daySeconds}
              />
            </label>
          ))}
          {alert}
          <Button type="submit" className="h-11" disabled={busy}>
            Save limits
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
