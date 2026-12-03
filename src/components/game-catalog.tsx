"use client";

import Link from "next/link";
import { useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { games } from "@/lib/games";
import { cn } from "@/lib/utils";

type View = "grid" | "list";

export function GameCatalog() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("grid");

  const q = query.trim().toLowerCase();
  const visible = games.filter(
    (g) => g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search games"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
            aria-label="Search games"
          />
        </div>
        <ToggleGroup
          variant="outline"
          value={[view]}
          onValueChange={(value) => {
            if (value[0]) setView(value[0] as View);
          }}
        >
          <ToggleGroupItem value="grid" aria-label="Grid view">
            <LayoutGrid />
          </ToggleGroupItem>
          <ToggleGroupItem value="list" aria-label="List view">
            <List />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {visible.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          No games match &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul
          className={cn(
            view === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "flex flex-col gap-2",
          )}
        >
          {visible.map((game) => (
            <li key={game.slug}>
              <Link href={`/games/${game.slug}`} className="group block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="h-full transition-colors group-hover:bg-muted/50">
                  <CardHeader
                    className={cn(view === "list" && "flex flex-row items-center gap-4")}
                  >
                    <div className="mb-2 flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <game.icon className="size-5" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CardTitle>{game.name}</CardTitle>
                      <CardDescription>{game.description}</CardDescription>
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
