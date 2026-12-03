"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Music } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isMusicOn, setMusicOn, startMusic, stopMusic, subscribeMusic } from "@/lib/music";

const useMusicOn = () => useSyncExternalStore(subscribeMusic, isMusicOn, () => false);

/**
 * Keeps the background music running across pages. Browsers block audio
 * until the visitor interacts, so it starts on the first click or key press.
 * It pauses while the tab is hidden.
 */
export function MusicPlayer() {
  const on = useMusicOn();

  useEffect(() => {
    if (!on) {
      stopMusic();
      return;
    }
    const start = () => {
      if (document.visibilityState === "visible") startMusic();
    };
    const onVisibility = () => (document.visibilityState === "visible" ? startMusic() : stopMusic());
    if (navigator.userActivation?.hasBeenActive) start();
    window.addEventListener("pointerdown", start, { once: true });
    window.addEventListener("keydown", start, { once: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [on]);

  return null;
}

export function MusicToggle() {
  const on = useMusicOn();

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={on ? "Music on. Turn music off." : "Music off. Turn music on."}
      aria-pressed={on}
      title={on ? "Music on" : "Music off"}
      onClick={() => setMusicOn(!on)}
      className="relative"
    >
      <Music className={on ? undefined : "opacity-50"} />
      {on ? null : (
        <span aria-hidden className="absolute h-0.5 w-5 rotate-45 rounded-full bg-current" />
      )}
    </Button>
  );
}
