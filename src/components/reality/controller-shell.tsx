"use client";

import { useEffect, type ReactNode } from "react";
import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { PAD_BEAT_MS } from "../../../convex/lib/reality";
import { Button } from "@/components/ui/button";
import { holdMusic } from "@/lib/music";
import { useWakeLock } from "@/lib/wake-lock";

/**
 * What every game's controller shares: it covers the page so a flying phone
 * can't press anything else, stays awake, and tells the room it's still there.
 */
export function ControllerShell({ code, padId, onDisconnect, children }: {
  code: string;
  padId: string;
  onDisconnect: () => void;
  children: ReactNode;
}) {
  const beat = useMutation(api.reality.beat);
  useWakeLock(true);
  useEffect(() => holdMusic(), []);

  useEffect(() => {
    const report = () => {
      if (document.visibilityState === "visible") void beat({ code, padId }).catch(() => undefined);
    };
    const timer = setInterval(report, PAD_BEAT_MS);
    document.addEventListener("visibilitychange", report);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", report);
    };
  }, [beat, code, padId]);

  // The page behind must not scroll under a tapping thumb.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Controller"
      className="fixed inset-0 z-40 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] select-none"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <p className="font-bold">
          Room <span className="tracking-[0.08em]">{code}</span>
        </p>
        <Button variant="outline" size="lg" onClick={onDisconnect}>
          <X />
          Disconnect
        </Button>
      </div>
      {children}
    </div>
  );
}
