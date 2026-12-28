"use client";

import { type ReactNode, useState } from "react";
import type { Mode, Route } from "@/lib/model";
import { TypeChip } from "../library/TypePicker";
import { changeMode } from "../transport/changeMode";
import { modeChoices, modeKey } from "../transport/journeyDraft";
import type { LegEditing } from "../transport/useLegDraft";

export function TransportKinds({
  draft: { trip, leg, check, change },
  home,
  chosen = leg.mode,
  picked,
  children,
}: {
  draft: LegEditing;
  home?: Route;
  chosen?: Mode | null;
  picked?: () => void;
  children?: ReactNode;
}) {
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
              change((now) => changeMode(now, mode, { trip, time: check.time, home }));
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
