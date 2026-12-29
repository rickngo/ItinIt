"use client";

import { type ReactNode, useState } from "react";
import type { Mode } from "@/lib/model";
import { TypeChip } from "../library/TypePicker";
import { changeMode } from "../transport/changeMode";
import { modeChoices, modeKey } from "../transport/transportDraft";
import type { LegEditing } from "../transport/useLegDraft";

export function TransportKinds({
  draft: { trip, leg, check, change },
  chosen: only,
  picked,
  children,
}: {
  draft: LegEditing;
  chosen?: Mode | null;
  picked?: () => void;
  children?: ReactNode;
}) {
  const chosen = only === undefined ? leg.mode : only;
  const [choices] = useState(() => modeChoices(trip));
  return (
    <div className="type-picker">
      <div className="type-group" role="group" aria-label="Kind of transport">
        {[...choices.presets, ...choices.custom].map((mode) => (
          <TypeChip
            key={modeKey(mode)}
            category="transport"
            subcategory={mode.type}
            pressed={!!chosen && modeKey(mode) === modeKey(chosen)}
            pick={() => {
              change((now) => changeMode(now, mode, { trip, time: check.time }));
              picked?.();
            }}
          >
            {mode.name}
          </TypeChip>
        ))}
        {children}
      </div>
    </div>
  );
}
