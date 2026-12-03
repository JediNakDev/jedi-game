"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import {
  LENGTH,
  MAX_GUESSES,
  dayIndex,
  guessProblem,
  hardModeProblem,
  localDay,
  shareText,
  type Mark,
} from "../../../convex/lib/wordGuess";
import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/confetti";
import { GameBar } from "@/components/game-bar";
import { errorText } from "@/lib/errors";
import { play, type Sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { NextWordIn, RulesButton, SettingsButton, ShareButton, StatsButton } from "./dialogs";
import { Keyboard, letterMarks } from "./keyboard";
import { TileBoard } from "./tiles";

const BASE = "/games/word-guess";
/** Seconds between tile flips; matches .anim-flip in globals.css. */
const FLIP_STEP = 0.11;
const markSound: Record<Mark, Sound> = { g: "markG", y: "markY", r: "markR" };
const PRAISE = ["Unreal!", "Brilliant!", "Sharp!", "Nice one!", "Solid.", "Close call!"];

type Mode = "daily" | "practice";

/**
 * Word Guess on one page: the daily word at /games/word-guess and practice
 * words at /games/word-guess/practice. Tabs switch with history.pushState.
 */
export function WordGuessApp() {
  const mode: Mode = usePathname().slice(BASE.length + 1).startsWith("practice") ? "practice" : "daily";
  // The player's own date decides the daily word. It stays put while the page is open.
  const [day] = useState(localDay);
  const number = dayIndex(day) + 1;

  const go = (to: Mode) => window.history.pushState(null, "", to === "daily" ? BASE : `${BASE}/practice`);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <GameBar title="Word Guess" onHome={() => go("daily")}>
        <RulesButton />
      </GameBar>
      <div role="tablist" aria-label="Mode" className="flex gap-1 self-center rounded-xl bg-muted p-1">
        {(["daily", "practice"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              play("tap");
              go(m);
            }}
            className={cn(
              "h-9 rounded-lg px-4 text-sm font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring",
              mode === m ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m === "daily" ? `Daily #${number}` : "Practice"}
          </button>
        ))}
      </div>
      <Play key={mode} mode={mode} day={day} title={mode === "daily" ? `Word Guess #${number}` : "Word Guess practice"} />
    </div>
  );
}

function Play({ mode, day, title }: { mode: Mode; day: string; title: string }) {
  const game = useQuery(api.wordGuess.get, { mode, day });
  const guess = useMutation(api.wordGuess.guess);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [shakes, setShakes] = useState(0);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  // Practice: the last word is over and the player asked for a new one.
  const [fresh, setFresh] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  // Rows already on the board when the page loaded don't flip in again.
  const [loadedRows, setLoadedRows] = useState<number | null>(null);
  if (game !== undefined && loadedRows === null) setLoadedRows(game?.guesses.length ?? 0);

  const showing = fresh && game && game.phase !== "playing" ? null : game;
  const rows = showing?.guesses ?? [];
  const over = showing ? showing.phase !== "playing" : false;
  const won = showing?.phase === "won";
  const hard = showing?.hard ?? false;
  const keyMarks = letterMarks(rows);

  function say(text: string, ms = 1600) {
    const id = Date.now();
    setToast({ text, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }
  function reject(text: string) {
    setShakes((n) => n + 1);
    play("error");
    say(text);
  }

  async function submit() {
    if (pending || over || game === undefined) return;
    const problem = guessProblem(typed) ?? (hard ? hardModeProblem(rows, typed) : null);
    if (problem) return reject(problem);
    setPending(true);
    play("submit");
    try {
      await guess({ mode, day, word: typed, fresh: fresh || undefined });
      setTyped("");
      setFresh(false);
    } catch (e) {
      reject(errorText(e));
    }
    setPending(false);
  }

  // When a guess comes back: flip sounds, then the result.
  const count = rows.length;
  useEffect(() => {
    if (loadedRows === null || count <= loadedRows || !showing) return;
    const last = showing.guesses[count - 1];
    [...last.marks].forEach((m, i) => play(markSound[m as Mark], i * FLIP_STEP + 0.1));
    const after = LENGTH * FLIP_STEP + 0.45;
    if (showing.phase === "won") {
      play("win", after);
      const timer = setTimeout(() => say(PRAISE[count - 1], 2200), after * 1000);
      const stats = setTimeout(() => setStatsOpen(true), after * 1000 + 1800);
      return () => {
        clearTimeout(timer);
        clearTimeout(stats);
      };
    }
    if (showing.phase === "lost") {
      play("lose", after);
      const stats = setTimeout(() => setStatsOpen(true), after * 1000 + 2200);
      return () => clearTimeout(stats);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per new row
  }, [count, loadedRows]);

  const letter = (c: string) => {
    if (over || pending) return;
    if (typed.length >= LENGTH) return;
    setTyped(typed + c);
    play("tap");
  };
  const erase = () => {
    if (over || pending || !typed) return;
    setTyped(typed.slice(0, -1));
    play("erase");
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [role=dialog]")) return;
    if (e.key === "Enter") void submit();
    else if (e.key === "Backspace") erase();
    else if (/^[a-z]$/i.test(e.key)) letter(e.key.toLowerCase());
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const share = showing && over ? shareText(title, rows.map((r) => r.marks), won, showing.hard) : null;
  const doneFooter = share ? (
    <div className="flex flex-wrap items-center gap-3 border-t pt-4">
      <ShareButton text={share} />
      {mode === "daily" ? (
        <p className="text-sm text-muted-foreground">
          Next word in <NextWordIn />
        </p>
      ) : null}
    </div>
  ) : null;

  return (
    <div className="flex flex-col items-center gap-3 sm:gap-5">
      {won && loadedRows !== null && count > loadedRows ? <Confetti /> : null}
      <div className="flex w-full max-w-lg items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {hard ? <span className="mr-2 rounded-md bg-(--eq-red) px-1.5 py-0.5 text-xs font-bold text-white">Hard</span> : null}
          {over ? (won ? `Solved in ${count}/${MAX_GUESSES}.` : "Out of guesses.") : `${MAX_GUESSES - count} guesses left.`}
        </p>
        <div className="flex gap-2">
          <StatsButton
            day={day}
            open={statsOpen}
            onOpenChange={setStatsOpen}
            highlight={mode === "daily" && won ? count : null}
            footer={mode === "daily" ? doneFooter : null}
          />
          <SettingsButton mode={mode} day={day} started={!over && count > 0} />
        </div>
      </div>

      <div className="relative flex w-full justify-center">
        {toast ? (
          <p
            key={toast.id}
            role="status"
            className="anim-pop absolute -top-2 z-10 rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground shadow-lg"
          >
            {toast.text}
          </p>
        ) : null}
        {game === undefined ? (
          <div className="aspect-[5/6] w-full max-w-[min(22rem,calc((100dvh-27rem)*0.8))]" aria-busy="true" />
        ) : (
          <TileBoard
            rows={rows}
            typed={over ? null : typed}
            pending={pending}
            shakes={shakes}
            animateFrom={loadedRows ?? 0}
            won={won}
          />
        )}
      </div>

      {over && showing ? (
        <div className="anim-rise flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl bg-card p-5 text-center shadow-[inset_0_0_0_1px_var(--border)]">
          <p className="text-lg">
            {won ? "You got it. The word was" : "The word was"}{" "}
            <strong className="text-2xl tracking-[0.15em] uppercase">{showing.answer}</strong>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {share ? <ShareButton text={share} /> : null}
            {mode === "practice" ? (
              <Button
                size="lg"
                variant="outline"
                className="h-11 text-base"
                onClick={() => {
                  play("start");
                  setFresh(true);
                  setLoadedRows(0);
                }}
              >
                New word
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Next word in <NextWordIn />
              </p>
            )}
          </div>
        </div>
      ) : null}

      <Keyboard marks={keyMarks} disabled={over || game === undefined} onLetter={letter} onErase={erase} onEnter={() => void submit()} />
    </div>
  );
}
