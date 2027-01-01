import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { KeyRound, Settings as SettingsIcon, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { MIN_WINNING_POINTS, MAX_WINNING_POINTS } from "../../../convex/lib/gemGuild";
import { isGuestUsername, MAX_NAME_LENGTH } from "../../../convex/lib/names";
import { MAX_PLAYERS } from "../../../convex/lib/gemGuild";
import { QrCode } from "@/components/reality/qr-code";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { play } from "@/lib/sound";
import { useAction } from "../hotel-murder/use-action";
import type { Room } from "./app";

export function Waiting({ room, token, url, exit }: { room: Room; token?: string; url: string; exit: () => void }) {
  const { code, roster, seat } = room;
  const { run, busy, alert } = useAction();
  const join = useMutation(api.gemGuild.join);
  const leave = useMutation(api.gemGuild.leave);
  const start = useMutation(api.gemGuild.start);
  const viewer = useQuery(api.users.viewer);
  const [typed, setName] = useState<string | null>(null);
  const name = typed ?? (viewer && !isGuestUsername(viewer.name) ? viewer.name : "");
  const full = roster.length >= MAX_PLAYERS;
  if (token && seat < 0)
    return (
      <form className="mx-auto grid w-full max-w-sm gap-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await join({ code, token, name }); play("join"); }); }}>
        <KeyRound className="size-10" />
        <h2 className="text-3xl font-bold">Join {code}</h2>
        {full ? <p>This room is full.</p> : <>
          <label htmlFor="name">What should the other players call you?</label>
          <Input autoComplete="off" id="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME_LENGTH} className="h-12 bg-card" />
          <Button type="submit" className="h-12 text-base" disabled={busy || !name.trim()}>Join game</Button>
        </>}
        {alert}
      </form>
    );
  return (
    <div className={token ? "mx-auto w-full max-w-md" : "grid items-start gap-6 md:grid-cols-[2fr_3fr] md:gap-10"}>
      {!token && (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-card p-6 text-center">
          <h2 className="text-2xl font-bold">Scan to join</h2>
          <QrCode url={url} className="w-full max-w-52 rounded-xl lg:max-w-64" />
          <strong className="text-5xl tracking-widest">{code}</strong>
          <p>Or enter this code in Gem Guild on your phone.</p>
        </div>
      )}
      <div className="grid gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight">{token ? "You’re in" : `Players · ${roster.length}/${MAX_PLAYERS}`}</h2>
        {token && <p>Keep this page open. Your turn will appear here when the host starts.</p>}
        <ul className="grid gap-x-5 sm:grid-cols-2">
          {roster.map(({ name: n }, i) => (
            <li key={n} className="flex min-h-12 items-center justify-between gap-1 border-b font-bold">
              <span className="wrap-anywhere">{n}{i === seat ? " (you)" : ""}</span>
              {!token && <Button variant="ghost" size="icon" disabled={busy} aria-label={`Remove ${n}`} onClick={() => run(() => leave({ code, name: n }))}><X /></Button>}
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground">Winning points: {room.winningPoints} · Turn limit: {room.turnLimit === 0 ? "none" : `${room.turnLimit} seconds`}</p>
        {token ? (
          <Button variant="outline" className="h-12" disabled={busy} onClick={() => run(async () => { await leave({ code, name: roster[seat].name }); exit(); })}>Leave game</Button>
        ) : (
          <>
            <Settings room={room} />
            <Button className="h-14 text-lg" disabled={busy || roster.length < 2} onClick={() => run(async () => { await start({ code }); play("start"); })}>
              {roster.length < 2 ? "Waiting for 2 players" : "Start game"}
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
  const settings = useMutation(api.gemGuild.settings);
  const { run, busy, alert } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-12 text-base" />}><SettingsIcon />Game settings</DialogTrigger>
      <DialogContent>
        <DialogTitle>Game settings</DialogTitle>
        <DialogDescription>Choose the winning points and time allowed per turn.</DialogDescription>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); void run(async () => { await settings({ code: room.code, turnLimit: Number(data.get("limit")), winningPoints: Number(data.get("winningPoints")) }); setOpen(false); }); }}>
          <label className="grid gap-1 text-sm font-semibold">Winning points
            <Input name="winningPoints" type="number" inputMode="numeric" min={MIN_WINNING_POINTS} max={MAX_WINNING_POINTS} step={1} required defaultValue={room.winningPoints} className="h-11 bg-card" />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Seconds per turn
            <select name="limit" className="h-11 rounded-md border bg-card px-3" defaultValue={room.turnLimit}>
              <option value={0}>No limit</option><option value={60}>60</option><option value={120}>120</option>
            </select>
          </label>
          {alert}
          <Button type="submit" className="h-11" disabled={busy}>Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
