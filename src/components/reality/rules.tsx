"use client";

import type { ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-bold tracking-tight">{title}</h3>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed">{children}</ul>
    </section>
  );
}

/** The "?" button: how Reality games work, in a dialog. */
export function RulesButton() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="How to play" title="How to play" />}>
        <CircleHelp />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] gap-5 overflow-y-auto p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">How to play</DialogTitle>
          <DialogDescription className="text-base">
            The game runs on a big screen. Your phone is the controller, for one to three players.
          </DialogDescription>
        </DialogHeader>
        <Section title="Pairing a phone">
          <li>Scan the code on the screen, or open Reality on your phone and enter the room code.</li>
          <li>Sign in on the phone with the same account, another account, or as a guest.</li>
          <li>Pick one of nine dino colors. No two players can have the same one.</li>
          <li>Tap Use this phone, and allow motion if your browser asks.</li>
          <li>Put both on the same Wi-Fi for the quickest jumps.</li>
        </Section>
        <Section title="Playing together">
          <li>Everyone has a lane with the same cacti. Whoever gets furthest wins.</li>
          <li>Lift your phone to say you&apos;re ready. The countdown starts once everyone is.</li>
          <li>If you join during a round, you&apos;re in the next one.</li>
        </Section>
        <Section title="Dino Run">
          <li>Lift the phone quickly to jump, then bring it back down. Hold on tight.</li>
          <li>If it misses your jumps, raise the sensitivity on the phone. If it jumps on its own, lower it.</li>
          <li>Clear every cactus. Hitting one ends the run, and alone, your next jump starts another.</li>
          <li>Without a phone, press space or the up arrow, or tap the game.</li>
          <li>A run counts for whoever holds the phone.</li>
        </Section>
      </DialogContent>
    </Dialog>
  );
}
