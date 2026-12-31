import { Circle, Coins, Gem, Leaf, Moon, Shell, UserRound, type LucideIcon } from "lucide-react";
import { bonusOf, costOf, designOf, PATRONS } from "../../../convex/lib/gemGuild";
import { cn } from "@/lib/utils";

const dark = "var(--gem-ink-dark)";
const light = "var(--gem-ink-light)";
export const GEMS: { name: string; fill: string; ink: string; Icon: LucideIcon }[] = [
  { name: "Pearl", fill: "var(--gem-pearl)", ink: dark, Icon: Shell },
  { name: "Lapis", fill: "var(--gem-lapis)", ink: light, Icon: Circle },
  { name: "Jade", fill: "var(--gem-jade)", ink: light, Icon: Leaf },
  { name: "Garnet", fill: "var(--gem-garnet)", ink: light, Icon: Gem },
  { name: "Amethyst", fill: "var(--gem-amethyst)", ink: light, Icon: Moon },
  { name: "Gold", fill: "var(--gem-gold)", ink: dark, Icon: Coins },
];

/** A number on its gem's color. Tokens are round and bonuses square, so they can't be mixed up. */
export function GemCount({ gem, n, square, className }: { gem: number; n: number; square?: boolean; className?: string }) {
  const { name, fill, ink, Icon } = GEMS[gem];
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 text-sm leading-none font-extrabold tabular-nums inset-ring inset-ring-black/15",
        square ? "rounded-md" : "rounded-full",
        className,
      )}
      style={{ background: fill, color: ink }}
    >
      <Icon aria-hidden className="size-[1em] shrink-0" strokeWidth={2.75} />
      <span className="sr-only">{name} </span>
      {n}
    </span>
  );
}

/** One count per gem, leaving out the zeros unless `all` is set. */
export function GemRow({ counts, square, all, className }: { counts: number[]; square?: boolean; all?: boolean; className?: string }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {counts.map((n, g) => (n > 0 || all ? <GemCount key={g} gem={g} n={n} square={square} className={cn(n === 0 && "opacity-35", className)} /> : null))}
    </span>
  );
}

/**
 * Each gem's card bonus stacked over its tokens, in six fixed columns, so a
 * gem always sits in the same place for every player. Gold has no bonus.
 */
export function GemStacks({ bonuses, tokens, className }: { bonuses: number[]; tokens: number[]; className?: string }) {
  return (
    <span className="grid grid-flow-col grid-cols-6 grid-rows-2 gap-1">
      {tokens.map((t, g) => [
        g < bonuses.length ? (
          <GemCount key={`b${g}`} gem={g} n={bonuses[g]} square className={cn(bonuses[g] === 0 && "opacity-35", className)} />
        ) : (
          <span key={`b${g}`} />
        ),
        <GemCount key={`t${g}`} gem={g} n={t} className={cn(t === 0 && "opacity-35", className)} />,
      ])}
    </span>
  );
}

export function cardLabel(id: number) {
  const { name, level, points } = designOf(id);
  const cost = costOf(id).flatMap((n, g) => (n ? [`${n} ${GEMS[g].name}`] : [])).join(", ");
  return `${name}, level ${level}, ${points} points, gives ${GEMS[bonusOf(id)].name}, costs ${cost}`;
}

/** A card: points and the gem it gives on a band of that gem's color, its cost below. */
export function CardFace({ id, ready, showName, className }: { id: number; ready?: boolean; showName?: boolean; className?: string }) {
  const { name, points } = designOf(id);
  const { fill, ink, Icon } = GEMS[bonusOf(id)];
  return (
    <span
      className={cn(
        "flex flex-col overflow-hidden rounded-lg bg-card text-left inset-ring inset-ring-border",
        ready && "outline-3 outline-(--eq-green)",
        className,
      )}
    >
      <span className="flex h-9 shrink-0 items-center justify-between px-2" style={{ background: fill, color: ink }}>
        <span className="text-2xl leading-none font-extrabold tabular-nums">{points || ""}</span>
        <Icon aria-hidden className="size-5" strokeWidth={2.5} />
      </span>
      {showName && <span className="truncate px-2 pt-1 text-xs font-semibold text-muted-foreground">{name}</span>}
      {/* Two columns on a phone, so a card with four costs still fits. */}
      <span className={cn("mt-auto gap-1", showName ? "flex flex-wrap p-1.5" : "grid grid-cols-2 p-1")}>
        {costOf(id).map((n, g) => (n ? <GemCount key={g} gem={g} n={n} className={showName ? "" : "px-1 py-1"} /> : null))}
      </span>
    </span>
  );
}

export function PatronFace({ patron, className }: { patron: number; className?: string }) {
  const { name, need } = PATRONS[patron];
  return (
    <span className={cn("flex flex-col gap-1.5 rounded-lg bg-card p-2 text-left inset-ring inset-ring-border", className)}>
      <span className="flex items-center gap-1 text-xs leading-tight font-bold">
        <UserRound aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{name.replace("The ", "")}</span>
        <span className="shrink-0">3 pts</span>
      </span>
      <GemRow counts={need} square />
    </span>
  );
}

export const LEVELS = ["I", "II", "III"];
