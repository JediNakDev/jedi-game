"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useMutation, useQuery } from "convex/react";
import { ChartColumn, CircleHelp, Settings2, Share2 } from "lucide-react";
import { MAX_GUESSES } from "../../../convex/lib/wordGuess";
import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { TileRow } from "./tiles";

type Mode = "daily" | "practice";

/** Time until the player's next local midnight, ticking every second. */
export function NextWordIn() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, []);
  if (now === null) return <span className="tabular-nums">--:--:--</span>;
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((midnight.getTime() - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return <span className="tabular-nums">{`${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`}</span>;
}

export function StatsView({ day, highlight }: { day: string; highlight?: number | null }) {
  const stats = useQuery(api.wordGuess.stats, { day });
  const most = stats ? Math.max(1, ...stats.distribution) : 1;
  const tiles = stats
    ? [
        { label: "Played", value: stats.played },
        { label: "Win %", value: stats.played ? Math.round((stats.won / stats.played) * 100) : 0 },
        { label: "Streak", value: stats.streak },
        { label: "Best streak", value: stats.maxStreak },
      ]
    : [];

  return (
    <div className="flex flex-col gap-5" aria-busy={!stats}>
      <ul className="grid grid-cols-4 gap-2">
        {tiles.map(({ label, value }, i) => (
          <li
            key={label}
            className="anim-drop flex flex-col items-center rounded-xl bg-muted px-1 py-3 text-center"
            style={{ "--delay": `${i * 60}ms` } as CSSProperties}
          >
            <span className="text-3xl font-extrabold tabular-nums">{value}</span>
            <span className="text-xs text-muted-foreground">{label}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-1.5">
        <h3 className="font-bold">Daily guesses</h3>
        {stats?.distribution.map((n, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="w-3 font-bold tabular-nums">{i + 1}</span>
            <span
              className={cn(
                "flex h-6 min-w-7 items-center justify-end rounded-md px-2 font-bold text-white tabular-nums transition-[width] duration-700",
                highlight === i + 1 ? "bg-(--eq-green)" : "bg-(--word-miss)",
              )}
              style={{ width: `${Math.max(8, (n / most) * 100)}%` }}
            >
              {n}
            </span>
          </div>
        ))}
      </div>
      {stats && stats.practicePlayed > 0 ? (
        <p className="text-sm text-muted-foreground">
          Practice: {stats.practiceWon} of {stats.practicePlayed} solved.
        </p>
      ) : null}
    </div>
  );
}

export function StatsButton({ day, open, onOpenChange, highlight, footer }: {
  day: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  highlight?: number | null;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="Statistics" title="Statistics" />}>
        <ChartColumn />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] gap-5 overflow-y-auto p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">Statistics</DialogTitle>
          <DialogDescription className="text-base">Your daily words, every day you&apos;ve played.</DialogDescription>
        </DialogHeader>
        <StatsView day={day} highlight={highlight} />
        {footer}
      </DialogContent>
    </Dialog>
  );
}

export function ShareButton({ text }: { text: string }) {
  const [done, setDone] = useState<string | null>(null);
  async function share() {
    play("tap");
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setDone("Copied");
    } catch {
      setDone(null);
    }
  }
  return (
    <Button size="lg" className="h-11 text-base" onClick={() => void share()}>
      <Share2 />
      {done ?? "Share"}
    </Button>
  );
}

export function SettingsButton({ mode, day, started }: { mode: Mode; day: string; started: boolean }) {
  const settings = useQuery(api.wordGuess.settings);
  const setHard = useMutation(api.wordGuess.setHard).withOptimisticUpdate((store, args) => {
    store.setQuery(api.wordGuess.settings, {}, { hard: args.hard });
    const game = store.getQuery(api.wordGuess.get, { mode: args.mode, day: args.day });
    if (game && game.phase === "playing") store.setQuery(api.wordGuess.get, { mode: args.mode, day: args.day }, { ...game, hard: args.hard });
  });
  const [error, setError] = useState<string | null>(null);
  const hard = settings?.hard ?? false;

  return (
    <Dialog onOpenChange={() => setError(null)}>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="Settings" title="Settings" />}>
        <Settings2 />
      </DialogTrigger>
      <DialogContent className="gap-5 p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">Settings</DialogTitle>
          <DialogDescription className="text-base">Saved to your account, for daily and practice words.</DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl bg-muted/60 p-4 has-disabled:cursor-default">
          <span className="flex flex-col gap-1">
            <span className="font-semibold">Hard mode</span>
            <span className="text-sm text-muted-foreground">
              Any revealed hints must be used in later guesses: greens stay in place, yellows stay in the word.
              {started && !hard ? " You can turn it on before your next word's first guess." : ""}
            </span>
          </span>
          <Switch
            checked={hard}
            disabled={settings === undefined || (started && !hard)}
            onCheckedChange={(next) => {
              setError(null);
              play("tap");
              setHard({ mode, day, hard: next }).catch((e) => setError(errorText(e)));
            }}
            className="mt-1"
          />
        </label>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** The "?" button: how to play. */
export function RulesButton() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="How to play" title="How to play" />}>
        <CircleHelp />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] gap-5 overflow-y-auto p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">How to play</DialogTitle>
          <DialogDescription className="text-base">Guess the five-letter word in {MAX_GUESSES} tries.</DialogDescription>
        </DialogHeader>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed">
          <li>Each guess must be a real five-letter word. Press Enter to play it.</li>
          <li>The tiles change color to show how close your guess was.</li>
          <li>A letter only lights up as many times as it appears in the answer.</li>
        </ul>
        <div className="flex flex-col gap-3 text-[0.9375rem]">
          <div className="flex flex-col gap-1.5">
            <ol className="max-w-[13rem]"><TileRow word="crane" marks="grrrr" /></ol>
            <p><strong>C</strong> is in the word and in the right spot.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <ol className="max-w-[13rem]"><TileRow word="pilot" marks="ryrrr" /></ol>
            <p><strong>I</strong> is in the word but in the wrong spot.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <ol className="max-w-[13rem]"><TileRow word="vague" marks="rrrrr" /></ol>
            <p>None of these letters are in the word.</p>
          </div>
        </div>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed">
          <li>Everyone gets the same daily word, and a new one at midnight where you are.</li>
          <li>Practice gives you a random word whenever you like. It doesn&apos;t count toward your streak.</li>
          <li>Hard mode, in settings, makes you use every hint you&apos;ve found.</li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}
