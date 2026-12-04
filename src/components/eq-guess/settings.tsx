"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { play } from "@/lib/sound";
import { api } from "../../../convex/_generated/api";
import { errorText } from "@/lib/errors";
import type { Game } from "./room";

/** The room's settings. Only the creator can change them, and only before the game starts. */
export function SettingsButton({ game }: { game: Game }) {
  const updateSettings = useMutation(api.eqGuess.updateSettings).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.eqGuess.get, { code: args.code });
    if (current) store.setQuery(api.eqGuess.get, { code: args.code }, { ...current, strictGuesses: args.strictGuesses });
  });
  const [error, setError] = useState<string | null>(null);
  const editable = game.isHost && game.phase === "waiting";

  return (
    <Dialog onOpenChange={() => setError(null)}>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="Room settings" title="Room settings" />}>
        <Settings2 />
      </DialogTrigger>
      <DialogContent className="gap-5 p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">Room settings</DialogTitle>
          <DialogDescription className="text-base">
            {editable
              ? "Both players see these. They lock when you start the game."
              : game.phase === "waiting"
                ? "Only the room creator can change these."
                : "Settings are locked once the game starts."}
          </DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl bg-muted/60 p-4 has-disabled:cursor-default">
          <span className="flex flex-col gap-1">
            <span className="font-semibold">Guesses must be true equations</span>
            <span className="text-sm text-muted-foreground">
              Every guess follows the same rules as a secret: true, one =, each symbol once, no leading zeros. Harder, and every guess
              tells you more.
            </span>
          </span>
          <Switch
            checked={game.strictGuesses}
            disabled={!editable}
            onCheckedChange={(strictGuesses) => {
              setError(null);
              play("tap");
              updateSettings({ code: game.code, strictGuesses }).catch((e) => setError(errorText(e)));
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
