"use client";

import { useState } from "react";
import { RemoveItem } from "../parts";
import type { Planner } from "../usePlanner";

export function useRemoving({
  view,
  saves,
  changes,
  library,
}: Pick<Planner, "view" | "saves" | "changes" | "library">) {
  const [removing, remove] = useState<string>();
  return {
    remove,
    question: removing && (
      <RemoveItem
        view={view}
        saves={saves}
        changes={changes}
        library={library}
        id={removing}
        close={() => remove(undefined)}
      />
    ),
  };
}
