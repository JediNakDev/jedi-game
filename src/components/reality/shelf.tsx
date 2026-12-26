"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BowlingBall, BowlingPin } from "./bowling-art";
import { REALITY_GAMES, type RealityGame } from "./games";
import { PixelSprite } from "./sprites";

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/** What each cartridge shows on its label. */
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

/** /games/reality: pick a game to show on this screen, or be a screen's controller. */
export function RealityShelf({
  onPick,
  onJoin,
  error,
}: {
  onPick: (game: RealityGame) => void;
  onJoin: (code: string) => void;
  error: string | null;
}) {
  const [code, setCode] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    onJoin(code.trim().toUpperCase());
  }

  return (
    <div className="flex flex-col gap-8">
      <p className="anim-rise max-w-prose text-lg text-muted-foreground">
        Games you play by moving. Open one on a computer, then use your phone as the controller. Friends can join on the same screen with theirs.
      </p>
      <div className="grid grid-cols-1 items-start gap-x-5 gap-y-7 sm:grid-cols-2">
        <ul className="flex flex-col gap-7">
          {(Object.keys(REALITY_GAMES) as RealityGame[]).map((key, i) => {
            const game = REALITY_GAMES[key];
            return (
              <li key={key} className="anim-drop" style={delay(120 + i * 90)}>
                <button
                  type="button"
                  onClick={() => onPick(key)}
                  className="cart w-full text-left"
                  style={{ "--cart": game.color } as CSSProperties}
                >
                  <div className="flex h-full flex-col gap-4 rounded-lg bg-card p-4 text-card-foreground sm:p-5">
                    {ART[key]}
                    <div className="flex items-end gap-3">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-2xl font-extrabold tracking-tight">{game.name}</h2>
                        <p className="mt-1 text-[0.9375rem] leading-snug text-muted-foreground">{game.description}</p>
                      </div>
                      <span
                        aria-hidden
                        className="grid size-10 shrink-0 place-items-center rounded-full text-white"
                        style={{ background: game.color }}
                      >
                        <ArrowRight className="size-5" />
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        <form
          onSubmit={submit}
          className="anim-rise flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6"
          style={delay(240)}
        >
          <h2 className="text-xl font-bold tracking-tight">Use this phone as a controller</h2>
          <Label htmlFor="code" className="text-base leading-normal font-normal text-muted-foreground">
            Enter the 5-character code shown on the big screen.
          </Label>
          <div className="mt-1 flex gap-2">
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
              className="h-11 font-bold tracking-[0.2em] uppercase md:text-base"
            />
            <Button type="submit" size="lg" variant="outline" className="h-11 text-base">
              Connect
            </Button>
          </div>
        </form>
      </div>
      {error ? (
        <p role="alert" className="anim-shake text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
