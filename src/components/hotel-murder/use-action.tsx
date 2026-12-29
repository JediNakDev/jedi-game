import { useState } from "react";
import { errorText } from "@/lib/errors";
import { play } from "@/lib/sound";

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
      play("error");
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    alert: error && (
      <p role="alert" className="text-destructive">
        {error}
      </p>
    ),
  };
}
