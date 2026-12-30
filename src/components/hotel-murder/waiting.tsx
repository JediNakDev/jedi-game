import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { KeyRound, Timer, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import {
  MAX_PLAYERS,
  MAX_SECONDS,
  MIN_SECONDS,
  MIN_PLAYERS,
  setupError,
  specials,
  type Setup,
} from "../../../convex/lib/hotelMurder";
import { games } from "../../../convex/lib/party";
import { isGuestUsername, MAX_NAME_LENGTH } from "../../../convex/lib/names";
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
  const viewer = useQuery(api.users.viewer);
  const [typed, setName] = useState<string | null>(null);
  // Start from the player's own name, unless it's still a generated guest username.
  const name = typed ?? (viewer && !isGuestUsername(viewer.name) ? viewer.name : "");
  const full = roster.length >= MAX_PLAYERS;
  const info = games[room.game];
  const hotel = room.game === "hotel-murder";
  const need = info.min - roster.length;
  const count = Math.max(roster.length, MIN_PLAYERS);
  const problem = hotel && setupError(room.setup, count);
  const tourists = count - room.setup.specials.length - 1;
  const limits = hotel
    ? `Day ${room.daySeconds}s · Dusk ${room.duskSeconds}s · Night ${room.nightSeconds}s`
    : `${info.first} ${room.nightSeconds}s · ${info.second} ${room.daySeconds}s`;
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
              maxLength={MAX_NAME_LENGTH}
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
    <div
      className={
        token ? "mx-auto w-full max-w-md" : "grid items-start gap-6 md:grid-cols-[2fr_3fr] md:gap-10"
      }
    >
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
          {token
            ? "You’re checked in"
            : `${hotel ? "Guest list" : "Players"} · ${roster.length}/${MAX_PLAYERS}`}
        </h2>
        {token && (
          <p>
            Keep this page open. Your {hotel ? "role and room" : "private card"} will appear here when the
            host starts.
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
        {hotel && (
          <section className="grid gap-1 rounded-xl border bg-card p-4">
            <h3 className="font-bold">
              {room.customSetup ? "Custom" : "Suggested"} setup for {count} players
            </h3>
            <p>
              {room.setup.floors} open floors · {room.setup.murders} initial murder markers
            </p>
            <p className="text-sm text-muted-foreground">
              {["Murderer", ...room.setup.specials, ...(tourists > 0 ? [`Tourist × ${tourists}`] : [])].join(
                " · ",
              )}
            </p>
            {problem && (
              <p role="alert" className="text-destructive">
                {problem}
              </p>
            )}
          </section>
        )}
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
              disabled={busy || need > 0 || !!problem}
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
  const hotel = room.game === "hotel-murder";
  const count = Math.max(MIN_PLAYERS, room.roster.length);
  const [custom, setCustom] = useState(room.customSetup);
  const [draft, setDraft] = useState<Setup>(room.setup);
  const problem = custom && setupError(draft, count);
  const { run, busy, alert } = useAction();
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value) {
          setCustom(room.customSetup);
          setDraft(room.setup);
        }
        setOpen(value);
      }}
    >
      <DialogTrigger render={<Button variant="outline" className="h-12 text-base" />}>
        <Timer />
        {hotel ? "Hotel setup & timers" : "Set time limits"}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{hotel ? "Hotel setup & timers" : "Time limits"}</DialogTitle>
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
                ...(hotel ? { duskSeconds: Number(data.get("dusk")), setup: custom ? draft : null } : {}),
              });
              setOpen(false);
            });
          }}
        >
          <div className={hotel ? "grid grid-cols-3 gap-2" : "grid gap-3"}>
            {(hotel ? (["day", "dusk", "night"] as const) : (["day", "night"] as const)).map((phase) => (
              <label key={phase} className="grid gap-1 text-sm font-semibold">
                {phase === "dusk"
                  ? "Dusk"
                  : phase === "night"
                    ? games[room.game].first
                    : games[room.game].second}
                <Input
                  name={phase}
                  type="number"
                  className="mt-auto h-11"
                  min={MIN_SECONDS}
                  max={MAX_SECONDS}
                  required
                  defaultValue={
                    phase === "night"
                      ? room.nightSeconds
                      : phase === "dusk"
                        ? room.duskSeconds
                        : room.daySeconds
                  }
                />
              </label>
            ))}
          </div>
          {hotel && (
            <>
              <label className="flex items-center gap-2 border-t pt-4 font-semibold">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={custom}
                  onChange={(e) => setCustom(e.target.checked)}
                />
                Customize board and roles
              </label>
              {!custom ? (
                <p className="text-sm text-muted-foreground">
                  Suggested settings update as players join. Customize to match your setup chart.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {(["floors", "murders"] as const).map((key) => (
                      <label key={key} className="grid gap-1 text-sm font-semibold">
                        {key === "floors" ? "Open floors" : "Initial murders"}
                        <Input
                          type="number"
                          required
                          className="h-11"
                          min={key === "floors" ? 2 : 0}
                          max={
                            key === "floors"
                              ? MAX_PLAYERS
                              : Number.isFinite(draft.floors)
                                ? Math.max(0, draft.floors * 3 - count)
                                : undefined
                          }
                          value={Number.isNaN(draft[key]) ? "" : draft[key]}
                          onChange={(e) => setDraft({ ...draft, [key]: e.target.valueAsNumber })}
                        />
                      </label>
                    ))}
                  </div>
                  <fieldset className="grid grid-cols-2 gap-1">
                    <legend className="mb-2 text-sm font-semibold">
                      1 Murderer · Tourist × {Math.max(0, count - 1 - draft.specials.length)} · Optional roles
                    </legend>
                    {specials.map((role) => (
                      <label key={role} className="flex min-h-10 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0"
                          checked={draft.specials.includes(role)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              specials: e.target.checked
                                ? [...draft.specials, role]
                                : draft.specials.filter((r) => r !== role),
                            })
                          }
                        />
                        {role}
                      </label>
                    ))}
                  </fieldset>
                  {problem && (
                    <p role="alert" className="text-sm text-destructive">
                      {problem}
                    </p>
                  )}
                </>
              )}
            </>
          )}
          {alert}
          <Button type="submit" className="h-11" disabled={busy || !!problem}>
            {hotel ? "Save settings" : "Save limits"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
