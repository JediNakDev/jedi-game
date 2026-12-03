"use client";

import type { ReactNode } from "react";

/**
 * The title bar every game page shares: the game's name (which goes back to
 * the game's home), an optional breadcrumb, and buttons like rules and settings.
 */
export function GameBar({
  title,
  onHome,
  crumb,
  children,
}: {
  title: string;
  onHome: () => void;
  crumb?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b pb-4">
      <h1 className="flex min-w-0 items-baseline gap-2 text-3xl leading-none font-extrabold tracking-[-0.035em] sm:text-5xl">
        <button
          type="button"
          onClick={onHome}
          className="shrink-0 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {title}
        </button>
        {crumb ? (
          <span key={crumb} className="anim-rise truncate text-lg font-bold tracking-tight text-muted-foreground sm:text-2xl">
            / {crumb}
          </span>
        ) : null}
      </h1>
      <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}
