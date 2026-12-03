"use client";

import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-bold tracking-tight">{title}</h3>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed">{children}</ul>
    </section>
  );
}

/** The "?" button: how chess works here, in a dialog. */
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
            Checkmate the other king before your clock runs out.
          </DialogDescription>
        </DialogHeader>
        <Section title="Moving">
          <li>Tap a piece, then a highlighted square. You can also drag it.</li>
          <li>Colors are picked at random when the game starts. White moves first.</li>
          <li>
            To castle, move your king onto its castling square or onto the rook. A pawn that reaches the last rank
            asks which piece it becomes.
          </li>
        </Section>
        <Section title="Fischer Random">
          <li>
            The back row is shuffled: bishops on opposite colors and the king somewhere between the rooks. Black
            mirrors White.
          </li>
          <li>
            Castling ends the same as in classic chess: king and rook land on g1 and f1 (short) or c1 and d1 (long).
            The squares between them must be empty, and the king can&apos;t pass through check.
          </li>
        </Section>
        <Section title="The clock">
          <li>Each player has their own time. It only runs on your turn.</li>
          <li>The increment adds a few seconds after each of your moves.</li>
          <li>
            Run out and you lose, unless your opponent has too little left to ever checkmate. Then it&apos;s a draw.
          </li>
        </Section>
        <Section title="Draws">
          <li>Stalemate, the same position three times, or 50 moves each with no capture or pawn move.</li>
          <li>Too little material left to checkmate, like king against king and knight.</li>
          <li>Offer a draw at any time. If your opponent accepts, the game ends.</li>
        </Section>
      </DialogContent>
    </Dialog>
  );
}
