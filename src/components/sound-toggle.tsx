"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isMuted, play, setMuted, subscribeMuted } from "@/lib/sound";

export function SoundToggle() {
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  const Icon = muted ? VolumeX : Volume2;

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={muted ? "Sound off. Turn sound on." : "Sound on. Turn sound off."}
      aria-pressed={!muted}
      title={muted ? "Sound off" : "Sound on"}
      onClick={() => {
        setMuted(!muted);
        if (muted) play("tap");
      }}
    >
      <Icon />
    </Button>
  );
}
