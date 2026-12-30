"use client";

import type { ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RealityGame } from "./games";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-bold tracking-tight">{title}</h3>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed">{children}</ul>
    </section>
  );
}

/** The "?" button: how Reality games work, in a dialog. In a room, only that game's rules. */
export function RulesButton({ game }: { game?: RealityGame }) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="How to play" title="How to play" />}>
        <CircleHelp />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] gap-5 overflow-y-auto p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">How to play</DialogTitle>
          <DialogDescription className="text-base">
            The game runs on a big screen. Your phone is the controller.
          </DialogDescription>
        </DialogHeader>
        <Section title="Pairing a phone">
          <li>Scan the code on the screen, or open the same game on your phone and enter the room code.</li>
          <li>Sign in on the phone with the same account, another account, or as a guest.</li>
          <li>Pick one of nine colors. No two players can have the same one.</li>
          <li>Tap Use this phone, and allow motion if your browser asks.</li>
          <li>Put both on the same Wi-Fi for the quickest response.</li>
        </Section>
        {game === "bowling" ? null : (
          <>
            <Section title="Dino Run together">
              <li>Up to three people can play. Everyone has a lane with the same cacti. Whoever gets furthest wins.</li>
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
          </>
        )}
        {game === "dino-run" ? null : (
          <Section title="Bowling">
            <li>Up to five people bowl at once, each on their own lane. The highest score after ten frames wins.</li>
            <li>Slide Aim left or right to point the dotted line at the pins.</li>
            <li>Hold the ball on your phone, swing your arm, and lift your thumb to throw. Keep hold of the phone itself.</li>
            <li>Swing harder for more speed, but hard throws stray more. Turn your wrist as you swing to curve the ball.</li>
            <li>Flicking the ball up the screen works too. The ball goes the way you flick, and curving the flick hooks it.</li>
            <li>A strike adds your next two balls, and a spare adds your next one.</li>
            <li>With no phone, aim with the left and right arrow keys, then hold space and let go.</li>
          </Section>
        )}
      </DialogContent>
    </Dialog>
  );
}
