"use client";

import { useState, type FormEvent } from "react";
import { MonitorPlay, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BowlingBall, BowlingPin } from "./bowling-art";
import { REALITY_GAMES, type RealityGame } from "./games";
import { PixelSprite } from "./sprites";

const ART: Record<RealityGame, React.ReactNode> = {
  "dino-run": (
    <div className="flex h-36 items-end gap-4 border-b-2 min-[360px]:gap-8 border-muted-foreground px-4 sm:h-40">
      <PixelSprite name="stand" className="mb-10 w-20" />
      <PixelSprite name="small" className="w-8" />
      <PixelSprite name="tall" className="ml-auto w-12" />
    </div>
  ),
  bowling: (
    <div className="flex h-36 items-end justify-between gap-4 border-b-2 border-muted-foreground px-4 sm:h-40">
      <BowlingBall color="teal" className="mb-1 w-20 shrink-0" />
      <div className="mb-1 flex min-w-0">
        {[0, 1, 2, 3].map((i) => (
          <BowlingPin key={i} className="w-11 min-w-0 shrink sm:w-12" />
        ))}
      </div>
    </div>
  ),
};

/** Old /games/reality links still accept a code for either game. */
export function RealityLobby({
  game,
  onHost,
  onJoin,
  error,
}: {
  game?: RealityGame;
  onHost: (game: RealityGame) => void;
  onJoin: (code: string) => void;
  error: string | null;
}) {
  const [code, setCode] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    onJoin(code.trim().toUpperCase());
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {game && (
        <section className="anim-rise flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-6">
          <div aria-hidden>{ART[game]}</div>
          <p className="text-muted-foreground">{REALITY_GAMES[game].description}</p>
          <Button size="lg" className="mt-auto h-12 text-base" onClick={() => onHost(game)}>
            <MonitorPlay /> Start on this screen
          </Button>
        </section>
      )}
      <form onSubmit={submit} className="anim-rise flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <Smartphone aria-hidden /> Join by phone
        </h2>
        <Label htmlFor="code" className="text-base leading-normal font-normal text-muted-foreground">
          Scan the QR code on the big screen or enter its five-character code to use this phone as a controller.
        </Label>
        <div className="mt-auto flex gap-2">
          <Input
            id="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            minLength={5}
            maxLength={5}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCDE"
            required
            className="h-12 font-bold tracking-[0.2em] uppercase md:text-base"
          />
          <Button type="submit" size="lg" variant="outline" className="h-12 text-base">
            Connect
          </Button>
        </div>
      </form>
      {error && <p role="alert" className="anim-shake text-sm font-medium text-destructive">{error}</p>}
    </div>
  );
}
