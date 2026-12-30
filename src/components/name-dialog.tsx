"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { UserPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { errorText } from "@/lib/errors";
import { api } from "../../convex/_generated/api";
import { cleanName, MAX_NAME_LENGTH } from "../../convex/lib/names";

/** The header's name: opens a dialog to pick the name other players see. */
export function NameDialog({ name, isGuest }: { name: string; isGuest: boolean }) {
  const setName = useMutation(api.users.setName);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const result = cleanName(draft);
    if ("error" in result) return setError(result.error);
    setBusy(true);
    try {
      await setName({ name: result.name });
      setOpen(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(name);
          setError(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button variant="ghost" size="sm" aria-label={`Change your name, ${name}`} title="Change your name" />
        }
      >
        <UserPen />
        <span className="hidden text-muted-foreground sm:inline">
          {isGuest ? "Playing as " : "Signed in as "}
          <span className="font-medium text-foreground">{name}</span>
        </span>
      </DialogTrigger>
      <DialogContent className="gap-5 p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">Your name</DialogTitle>
          <DialogDescription className="text-base">
            Other players see this in rooms and match history.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="display-name">Name</Label>
            <Input
              id="display-name"
              autoComplete="nickname"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              maxLength={MAX_NAME_LENGTH}
              disabled={busy}
              className="h-11 text-base md:text-base"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={busy || !draft.trim()} className="h-11 text-base">
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
