import { useEffect, useEffectEvent, useState } from "react";
import { PAD_TIMEOUT_MS } from "../../../convex/lib/reality";
import type { Room } from "./screen";

/** Far enough back that it's an old phone, not a clock that's a little off. */
const LONG_GONE_MS = 60_000;

/** The room's phones that have been heard from lately. */
export function useAlivePads(pads: Room["pads"]) {
  const heard = pads.map((pad) => `${pad.id} ${pad.seenAt}`);
  // The last message from each phone that has since gone quiet.
  const [silent, setSilent] = useState<string[]>([]);

  // Counting from when the news arrived, so the clocks don't have to agree.
  const check = useEffectEvent((arrived: Map<string, number>) => {
    const now = Date.now();
    for (const key of arrived.keys()) if (!heard.includes(key)) arrived.delete(key);
    pads.forEach((pad, i) => {
      if (!arrived.has(heard[i])) arrived.set(heard[i], now - pad.seenAt > LONG_GONE_MS ? 0 : now);
    });
    const next = heard.filter((key) => now - arrived.get(key)! >= PAD_TIMEOUT_MS);
    setSilent((before) => (before.join() === next.join() ? before : next));
  });
  useEffect(() => {
    const arrived = new Map<string, number>();
    const run = () => check(arrived);
    const first = setTimeout(run, 0);
    const timer = setInterval(run, 500);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  return pads.filter((_, i) => !silent.includes(heard[i]));
}
