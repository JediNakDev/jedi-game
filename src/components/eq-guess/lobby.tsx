"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { play } from "@/lib/sound";
import { api } from "../../../convex/_generated/api";

export function errorText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : "Couldn't reach the server. Check your connection and try again.";
}

export function EqGuessLobby() {
  const router = useRouter();
  const create = useMutation(api.eqGuess.create);
  const join = useMutation(api.eqGuess.join);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function startGame() {
    play("submit");
    setPending(true);
    setError(null);
    try {
      router.push(`/games/eq-guess/${await create()}`);
    } catch (e) {
      setError(errorText(e));
      setPending(false);
      play("error");
    }
  }

  async function joinGame(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    play("submit");
    setPending(true);
    setError(null);
    try {
      await join({ code: trimmed });
      router.push(`/games/eq-guess/${trimmed}`);
    } catch (e) {
      setError(errorText(e));
      setPending(false);
      play("error");
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-3 rounded-2xl bg-card p-6 shadow-[inset_0_0_0_1px_var(--border)]">
        <h2 className="text-xl font-bold tracking-tight">Create a room</h2>
        <p className="text-muted-foreground">You&apos;ll get a code to send to your opponent. Start the game once they join.</p>
        <Button size="lg" className="mt-auto h-11 text-base" disabled={pending} onClick={() => void startGame()}>
          Create room
        </Button>
      </div>
      <form
        onSubmit={joinGame}
        className="flex flex-col gap-3 rounded-2xl bg-card p-6 shadow-[inset_0_0_0_1px_var(--border)]"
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
            maxLength={5}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCDE"
            required
            className="h-11 font-bold tracking-[0.2em] uppercase md:text-base"
          />
          <Button type="submit" size="lg" variant="outline" className="h-11 text-base" disabled={pending}>
            Join
          </Button>
        </div>
      </form>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive sm:col-span-2">
          {error}
        </p>
      ) : null}
    </div>
  );
}
