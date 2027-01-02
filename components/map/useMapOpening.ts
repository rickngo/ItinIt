import { useEffect, useSyncExternalStore } from "react";
import { countMap, MapLimitError } from "@/lib/cloud";
import { noteProblem } from "@/lib/problems";

type Opening = "waiting" | "allowed" | "limited" | "failed";

let opening: Opening | undefined;
const listeners = new Set<() => void>();

function show(next: Opening) {
  opening = next;
  for (const listener of listeners) listener();
}

async function openMap() {
  if (opening === "waiting" || opening === "allowed") return;
  show("waiting");
  try {
    await countMap();
    show("allowed");
  } catch (error) {
    if (error instanceof MapLimitError) return show("limited");
    noteProblem("Map", error);
    show("failed");
  }
}

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useMapOpening() {
  const state = useSyncExternalStore(
    listen,
    () => opening ?? "waiting",
    () => "waiting" as const,
  );
  useEffect(() => {
    void openMap();
  }, []);
  return { state, retry: () => void openMap() };
}
