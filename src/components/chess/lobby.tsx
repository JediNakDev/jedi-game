"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { CLASSIC_START, randomFischerStart } from "../../../convex/lib/chess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { play } from "@/lib/sound";
import { MiniBoard } from "./board";
import { ClockPicker } from "./clock-picker";
import { DEFAULT_CLOCK, VARIANTS, clockSentence, type ClockSetting, type Variant } from "./variants";

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;
const card = "flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6";

// A fixed Fischer Random start for the first paint, so server and browser agree.
const FIRST_SHUFFLE = "bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w HFhf - 0 1";

/** The Fischer Random card's board reshuffles every couple of seconds. */
function useShuffledStart(on: boolean) {
  const [fen, setFen] = useState(FIRST_SHUFFLE);
  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setFen(randomFischerStart()), 1800);
    return () => clearInterval(id);
  }, [on]);
  return fen;
}

function JoinForm({ onJoin, index }: { onJoin: (code: string) => void; index: number }) {
  const [code, setCode] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onJoin(code.trim().toUpperCase());
  };
  return (
    <form onSubmit={submit} className={`anim-rise ${card}`} style={delay(180 + index * 60)}>
      <h2 className="text-xl font-bold tracking-tight">Join a room</h2>
      <Label htmlFor="code" className="text-base font-normal text-muted-foreground">
        Got a code from a friend? The room already knows the variant and clock.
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
          className="h-11 font-bold tracking-[0.2em] uppercase md:text-base"
        />
        <Button type="submit" size="lg" variant="outline" className="h-11 text-base">
          Join
        </Button>
      </div>
    </form>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="anim-shake text-sm font-medium text-destructive sm:col-span-2">
      {error}
    </p>
  ) : null;
}

/** /games/chess: pick a variant, or join a room by code. */
export function ChessHome({
  onPick,
  onJoin,
  error,
}: {
  onPick: (variant: Variant) => void;
  onJoin: (code: string) => void;
  error: string | null;
}) {
  const shuffled = useShuffledStart(true);
  return (
    <div className="flex flex-col gap-8">
      <p className="anim-rise max-w-prose text-lg text-muted-foreground">
        Play a friend in real time, on a clock. Pick a variant to set up a room.
      </p>
      <ul className="grid gap-x-5 gap-y-7 sm:grid-cols-2">
        {VARIANTS.map((variant, i) => (
          <li key={variant.key} className="anim-drop" style={delay(120 + i * 90)}>
            <button
              type="button"
              onClick={() => {
                play("tap");
                onPick(variant);
              }}
              className="cart w-full text-left"
              style={{ "--cart": variant.color } as CSSProperties}
            >
              <div className="flex h-full flex-col gap-4 rounded-lg bg-card p-4 text-card-foreground sm:p-5">
                <MiniBoard
                  fen={variant.key === "classic" ? CLASSIC_START : shuffled}
                  label={`${variant.name} starting position`}
                  className="w-full"
                />
                <div className="flex items-end gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-2xl font-extrabold tracking-tight">{variant.name}</h2>
                    <p className="mt-1 text-[0.9375rem] leading-snug text-muted-foreground">{variant.tagline}</p>
                  </div>
                  <span
                    aria-hidden
                    className="grid size-10 shrink-0 place-items-center rounded-full text-white"
                    style={{ background: variant.color }}
                  >
                    <ArrowRight className="size-5" />
                  </span>
                </div>
              </div>
            </button>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <JoinForm onJoin={onJoin} index={2} />
        <ErrorLine error={error} />
      </div>
    </div>
  );
}

/** /games/chess/<variant>: choose a clock and make a room. */
export function ChessLobby({
  variant,
  onCreate,
  onJoin,
  error,
}: {
  variant: Variant;
  onCreate: (clock: ClockSetting) => void;
  onJoin: (code: string) => void;
  error: string | null;
}) {
  const [clock, setClock] = useState<ClockSetting>(DEFAULT_CLOCK);
  const shuffled = useShuffledStart(variant.key === "fischerRandom");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <MiniBoard
          fen={variant.key === "classic" ? CLASSIC_START : shuffled}
          label={`${variant.name} starting position`}
          className="anim-pop w-40 shrink-0 shadow-[0_0_0_4px_var(--card),0_0_0_6px_var(--border)]"
        />
        <p className="anim-rise max-w-prose text-lg text-muted-foreground">{variant.description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`anim-rise ${card}`} style={delay(120)}>
          <h2 className="text-xl font-bold tracking-tight">Create a room</h2>
          <ClockPicker value={clock} onChange={setClock} />
          <p className="text-sm text-muted-foreground">{clockSentence(clock)}</p>
          <Button size="lg" className="mt-auto h-11 text-base" onClick={() => onCreate(clock)}>
            Create room
          </Button>
        </div>
        <JoinForm onJoin={onJoin} index={1} />
        <ErrorLine error={error} />
      </div>
    </div>
  );
}
