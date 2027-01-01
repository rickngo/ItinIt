import type { ActivityId } from "@/lib/model";
import { useState } from "react";
import { createMemory } from "../ui/hooks/memory";
import { useScoped } from "../ui/hooks/useScoped";
import type { LibraryMemory } from "./libraryMemory";

/** What the lists remember while other pages are open, and what was just added to them. */
export function useRecent(trip: string) {
  const [memory] = useState(createMemory<LibraryMemory>);
  const [searches] = useState(createMemory<{ query: string }>);
  const [recent, setRecent] = useScoped<string[]>(trip, []);
  return {
    memory,
    searches,
    recent,
    dismissRecent: () => setRecent([]),
    addRecent: (id: ActivityId) => setRecent([id, ...recent]),
  };
}
