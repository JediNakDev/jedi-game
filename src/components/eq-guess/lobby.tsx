"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { ConvexError } from "convex/values";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EquationCells } from "./equation-cells";
import { ClueLegend } from "./rules";

export function errorText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : "Couldn't reach the server. Check your connection and try again.";
}

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export function EqGuessLobby({
  onCreate,
  onJoin,
  error,
}: {
  onCreate: () => void;
  onJoin: (code: string) => void;
  error: string | null;
}) {
  const [code, setCode] = useState("");

  function submitJoin(e: FormEvent) {
    e.preventDefault();
    onJoin(code.trim().toUpperCase());
  }

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <p className="anim-rise max-w-prose text-lg text-muted-foreground">
          You and your opponent each hide a nine-cell equation. Take turns guessing each other&apos;s. Every guess
          comes back lit up, and the first to crack the other&apos;s equation wins.
        </p>
        <p className="anim-rise max-w-prose text-sm text-muted-foreground" style={delay(60)}>
          Heavily inspired by the final game of{" "}
          <cite className="font-medium text-foreground not-italic">The Devil&apos;s Plan</cite> season 3.
        </p>
        <div className="anim-rise mt-3 flex flex-col gap-2" style={delay(120)} aria-label="Example guess and clues">
          <EquationCells value="12*3+4=40" marks="gygyrygry" label="Example guess with clues" />
          <ClueLegend />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div
          className="anim-rise flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6"
          style={delay(180)}
        >
          <h2 className="text-xl font-bold tracking-tight">Create a room</h2>
          <p className="text-muted-foreground">
            You&apos;ll get a code to send to your opponent. Start the game once they join.
          </p>
          <Button size="lg" className="mt-auto h-11 text-base" onClick={onCreate}>
            Create room
          </Button>
        </div>
        <form
          onSubmit={submitJoin}
          className="anim-rise flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6"
          style={delay(240)}
        >
          <h2 className="text-xl font-bold tracking-tight">Join a room</h2>
          <Label htmlFor="code" className="text-base font-normal text-muted-foreground">
            Enter the 5-character code from the room creator.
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
        {error ? (
          <p role="alert" className="anim-shake text-sm font-medium text-destructive sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
