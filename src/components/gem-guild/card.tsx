"use client";
import { Circle, Gem, Leaf, Moon, Shell, Coins, type LucideIcon } from "lucide-react";
import { bonusOf, bonuses, costOf, designOf, priceFor, type Action } from "../../../convex/lib/gemGuild";

export const GEM_META: { name: string; var: string; Icon: LucideIcon }[] = [
  { name: "Pearl", var: "--gem-pearl", Icon: Shell },
  { name: "Lapis", var: "--gem-lapis", Icon: Circle },
  { name: "Jade", var: "--gem-jade", Icon: Leaf },
  { name: "Garnet", var: "--gem-garnet", Icon: Gem },
  { name: "Amethyst", var: "--gem-amethyst", Icon: Moon },
  { name: "Gold", var: "--gem-gold", Icon: Coins },
];

export function GemIcon({ gem, className }: { gem: number; className?: string }) {
  const m = GEM_META[gem];
  return <m.Icon className={className} style={{ color: `var(${m.var})` }} aria-label={m.name} />;
}

export function GemPips({ counts, className = "size-4" }: { counts: number[]; className?: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {counts.map((n, g) => n > 0 ? (
        <span key={g} className="inline-flex items-center gap-0.5 font-bold tabular-nums">
          <GemIcon gem={g} className={className} />{n}
        </span>
      ) : null)}
    </span>
  );
}

export function CardView({ id, myBonuses, onClick, selected, small }: { id: number; myBonuses?: number[]; onClick?: () => void; selected?: boolean; small?: boolean }) {
  const d = designOf(id);
  const price = myBonuses ? priceFor(id, myBonuses) : costOf(id);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} aria-label={`${d.name}, level ${d.level}, ${d.points} points, bonus ${GEM_META[bonusOf(id)].name}`}
      className={`flex ${small ? "min-h-24 w-24" : "min-h-28 w-28 sm:w-32"} flex-col gap-1 rounded-xl border-2 bg-card p-2 text-left shadow-sm ${selected ? "border-primary ring-2 ring-primary" : "border-border"} ${onClick ? "min-h-10 cursor-pointer" : ""}`}>
      <span className="flex items-center justify-between gap-1">
        <span className="text-xs font-bold uppercase">Lv {d.level}</span>
        <span className="rounded bg-primary px-1.5 text-xs font-bold text-primary-foreground">{d.points} pts</span>
      </span>
      <span className="text-sm font-bold leading-tight">{d.name}</span>
      <span className="mt-auto flex items-center justify-between">
        <GemPips counts={price} className="size-3.5" />
        <GemIcon gem={bonusOf(id)} className="size-5" />
      </span>
    </Tag>
  );
}

export function PatronView({ patron, bonuses: b }: { patron: number; bonuses?: number[] }) {
  const p = [{ name: "The Harbourmaster", need: [4, 3, 0, 0, 0] }, { name: "The Botanist", need: [0, 4, 3, 0, 0] }, { name: "The Vintner", need: [0, 0, 4, 3, 0] }, { name: "The Duchess", need: [0, 0, 0, 4, 3] }, { name: "The Abbess", need: [3, 0, 0, 0, 4] }, { name: "The Clockmaker", need: [3, 2, 2, 0, 0] }, { name: "The Cartographer", need: [0, 3, 2, 2, 0] }, { name: "The Apothecary", need: [0, 0, 3, 2, 2] }, { name: "The Playwright", need: [2, 0, 0, 3, 2] }, { name: "The Banker", need: [2, 2, 0, 0, 3] }][patron];
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-2">
      <span className="text-sm font-bold">{p.name} <span className="text-xs font-normal text-muted-foreground">3 pts</span></span>
      <GemPips counts={p.need} className="size-3.5" />
      {b && <span className="text-xs text-muted-foreground">You have: <GemPips counts={b} className="size-3" /></span>}
    </div>
  );
}

export function shortfall(id: number, tokens: number[], b: number[]) {
  const price = priceFor(id, b);
  const short: number[] = [];
  let goldNeeded = 0;
  for (let i = 0; i < 5; i++) { if (tokens[i] < price[i]) { short.push(i); goldNeeded += price[i] - tokens[i]; } }
  if (goldNeeded > tokens[5]) short.push(5);
  return { price, short, goldNeeded, affordable: short.length === 0 };
}

export type { Action };
export { bonuses };
