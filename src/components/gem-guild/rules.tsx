import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function Rules() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="icon" aria-label="How to play" />}>
        <CircleHelp />
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto text-base sm:max-w-lg">
        <DialogTitle>How to play</DialogTitle>
        <DialogDescription>2–5 players, one shared screen, one phone each. Reach the winning-points target (15 by default, adjustable in game settings), then finish the round so everyone has equal turns.</DialogDescription>
        <p><strong>On your turn, do one:</strong> take 3 different gems (or 2 of one gem when at least 4 are left), buy a card you can afford, reserve a card (and take a gold if available), or pass only when no other action is possible.</p>
        <p>Card costs are reduced by your bonus gems. Gold pays for any shortfall. Hold at most 10 tokens — return extras when you take gems or reserve.</p>
        <p>Patrons are worth 3 points each. When your bonuses meet a patron&apos;s needs, take that patron. If several qualify, choose one.</p>
        <p>Reserve up to 3 cards. Buy reserved cards later. The host screen shows the table; your phone shows your tokens, bonuses and reserved cards.</p>
      </DialogContent>
    </Dialog>
  );
}
