import type { ReactNode } from "react";

/** A paired phone on the big screen: who it is, and how they're doing. */
export function PlayerCard({ art, name, children }: { art: ReactNode; name: string; children: ReactNode }) {
  return (
    <li className="anim-sink flex items-center gap-4 rounded-2xl bg-card px-4 py-3 shadow-[inset_0_0_0_1px_var(--border)]">
      {art}
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{name}</p>
        {children}
      </div>
    </li>
  );
}
