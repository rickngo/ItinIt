"use client";

import { useState } from "react";
import { RemoveItem } from "../parts";
import type { Planner } from "../usePlanner";

export function useRemoving({
  view,
  saving,
  changes,
  library,
}: Pick<Planner, "view" | "saving" | "changes" | "library">) {
  const [removing, remove] = useState<string>();
  return {
    remove,
    question: removing && (
      <RemoveItem
        view={view}
        saving={saving}
        changes={changes}
        library={library}
        id={removing}
        close={() => remove(undefined)}
      />
    ),
  };
}
