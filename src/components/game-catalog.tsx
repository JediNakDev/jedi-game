"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { LayoutGrid, Rows3, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { games, type Game } from "@/lib/games";

type View = "grid" | "list";
const filters = ["All", "Boardgame", "Chess", "Reality"] as const;

function matches(game: Game, q: string) {
  return [game.name, game.description, game.tag].some((value) => value?.toLowerCase().includes(q));
}

function GameTag({ tag }: Pick<Game, "tag">) {
  return tag ? (
    <span className="w-fit rounded-full border bg-muted px-2.5 py-0.5 text-xs font-semibold tracking-normal text-muted-foreground">
      {tag}
    </span>
  ) : null;
}

export function GameCatalog() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("grid");

  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const q = query.trim().toLowerCase();
  const visible = games.filter((g) => (filter === "All" || g.tag === filter) && matches(g, q));

  return (
    <section aria-label="Games" className="flex flex-col gap-6">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search games or tags"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-12 rounded-xl bg-card pl-11 text-base md:text-base"
            aria-label="Search games"
          />
        </div>
        <ToggleGroup
          variant="outline"
          value={[view]}
          onValueChange={(value) => {
            if (value[0]) setView(value[0] as View);
          }}
          className="h-12"
          aria-label="Layout"
        >
          <ToggleGroupItem value="grid" aria-label="Grid" className="h-12 w-12 bg-card">
            <LayoutGrid />
          </ToggleGroupItem>
          <ToggleGroupItem value="list" aria-label="List" className="h-12 w-12 bg-card">
            <Rows3 />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
          {filters.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={filter === tag}
              onClick={() => setFilter(tag)}
              className="min-h-10 cursor-pointer rounded-full border bg-card px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:px-4"
            >
              {tag}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {q || filter !== "All" ? `${visible.length} of ${games.length} games` : `${games.length} games`}
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-6 py-16 text-center">
          <p className="font-semibold">No game matches “{query.trim()}”.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            <button
              className="font-semibold underline"
              onClick={() => {
                setQuery("");
                setFilter("All");
              }}
            >
              Clear search and filters
            </button>
          </p>
        </div>
      ) : view === "grid" ? (
        <ul className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((game, i) => (
            <li
              key={game.slug}
              className="anim-drop"
              style={{ "--delay": `${200 + i * 90}ms` } as CSSProperties}
            >
              <Link
                href={`/games/${game.slug}`}
                className="cart"
                style={{ "--cart": game.color } as CSSProperties}
              >
                <div className="flex h-full flex-col gap-4 rounded-lg bg-card p-5 text-card-foreground">
                  <div className="flex items-center justify-between gap-2">
                    <game.icon
                      className="size-9"
                      style={{ color: game.color }}
                      strokeWidth={2.25}
                      aria-hidden
                    />
                    <GameTag tag={game.tag} />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">{game.name}</h2>
                    <p className="mt-1 text-[0.9375rem] leading-snug text-muted-foreground">
                      {game.description}
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visible.map((game, i) => (
            <li key={game.slug} className="anim-rise" style={{ "--delay": `${i * 60}ms` } as CSSProperties}>
              <Link
                href={`/games/${game.slug}`}
                className="spine"
                style={{ "--cart": game.color } as CSSProperties}
              >
                <span className="spine-grip">
                  <game.icon className="size-5" strokeWidth={2.5} aria-hidden />
                </span>
                <span className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="flex shrink-0 flex-wrap items-center gap-2 font-bold tracking-tight sm:w-36 sm:flex-col sm:items-start sm:gap-1">
                    {game.name}
                    <GameTag tag={game.tag} />
                  </span>
                  <span className="text-sm text-muted-foreground">{game.description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
