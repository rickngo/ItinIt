import { useRef, useState } from "react";
import { attempt } from "@/lib/attempt";
import { message } from "../message";

export function useTask() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<void>, fallback?: string) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    await attempt(task, {
      failed: (e) => setError(message(e, fallback)),
      done: () => {
        running.current = false;
        setBusy(false);
      },
    });
  }
  return { busy, error, run, clearError: () => setError("") };
}
