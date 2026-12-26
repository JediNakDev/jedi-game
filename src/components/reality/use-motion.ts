import { useEffect, useEffectEvent, useState } from "react";
import type { MotionSample, Vector } from "@/lib/jump-detector";

/** No reading by then means there's no sensor, or the browser keeps it from the page. */
const SENSOR_WAIT_MS = 2000;

/** iPhones only share motion after the player says yes, and only ask from a tap. */
export async function askForMotion() {
  const sensor = typeof DeviceMotionEvent === "undefined" ? null : DeviceMotionEvent;
  const ask = (sensor as { requestPermission?: () => Promise<string> } | null)?.requestPermission;
  if (!ask) return;
  try {
    await ask.call(sensor);
  } catch {
    // Refused. No readings will arrive, and the controller offers touch instead.
  }
}

const vector = (v: DeviceMotionEventAcceleration | null): Vector | null =>
  v && v.x !== null && v.y !== null && v.z !== null ? { x: v.x, y: v.y, z: v.z } : null;

/**
 * Passes on every sensor reading, with how fast the phone is turning around its
 * long side. Returns whether the sensor works, or null before that's known.
 */
export function useMotion(onSample: (sample: MotionSample, turn: number) => void) {
  const [works, setWorks] = useState<boolean | null>(null);
  const sampled = useEffectEvent(onSample);
  useEffect(() => {
    let heard = false;
    const timer = setTimeout(() => setWorks(false), SENSOR_WAIT_MS);
    const listener = (e: DeviceMotionEvent) => {
      const total = vector(e.accelerationIncludingGravity);
      if (!total) return;
      if (!heard) {
        heard = true;
        clearTimeout(timer);
        setWorks(true);
      }
      sampled({ at: e.timeStamp, total, linear: vector(e.acceleration) }, e.rotationRate?.gamma ?? 0);
    };
    window.addEventListener("devicemotion", listener);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("devicemotion", listener);
    };
  }, []);
  return works;
}
