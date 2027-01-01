"use client";

import { type ItemId } from "@/lib/model";
import { useState } from "react";
import { RemoveItem } from "../parts";
import type { Planner } from "../usePlanner";

export function useRemoving({
  view,
  saving,
  changes,
  library,
}: Pick<Planner, "view" | "saving" | "changes" | "library">) {
  const [removing, remove] = useState<ItemId>();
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
