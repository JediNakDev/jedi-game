"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api } from "../../../convex/_generated/api";
import { errorText } from "@/lib/errors";
import { ClockPicker } from "./clock-picker";
import type { ChessGame } from "./room";

/** The room's time control. Only the creator can change it, and only before the game starts. */
export function SettingsButton({ game }: { game: ChessGame }) {
  const updateSettings = useMutation(api.chess.updateSettings).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.chess.get, { code: args.code });
    if (current) {
      store.setQuery(api.chess.get, { code: args.code }, {
        ...current,
        initialMs: args.initialMs,
        incrementMs: args.incrementMs,
      });
    }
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
        <ClockPicker
          value={{ initialMs: game.initialMs, incrementMs: game.incrementMs }}
          disabled={!editable}
          onChange={(clock) => {
            setError(null);
            updateSettings({ code: game.code, ...clock }).catch((e) => setError(errorText(e)));
          }}
        />
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
