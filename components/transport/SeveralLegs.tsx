"use client";

import { type RefObject } from "react";
import { Clock3, Plus } from "lucide-react";
import { elapsedTime, type LegId, type Trip } from "@/lib/model";
import { firstOf, lastOf, sure } from "@/lib/sure";
import type { Problems } from "../ui/fields/useProblem";
import { DetailAction, RemoveLine } from "../ui/windows/DetailAction";
import { LineHeading } from "../ui/windows/LineHeading";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import type { LegCheck } from "./inspectLegs";
import { LegCards } from "./LegCards";
import { LegForm } from "./LegForm";
import { clocks, days, localHours } from "./legTimes";
import { Nights } from "./Nights";
import type { LegDraft } from "./transportDraft";
import { TravelersLine } from "./TravelersLine";
import type { TransportWindowName, TransportWindowProps } from "./useLegDraft";
import type { Legs } from "./useLegs";
import type { OpenLegs } from "./useOpenLegs";

function Total({ legs, checks }: { legs: LegDraft[]; checks: LegCheck[] }) {
  const { start } = firstOf(legs);
  const last = lastOf(checks);
  const { end } = clocks(lastOf(legs), last);
  const timed = checks.filter((c) => c.time).length;
  return (
    <div className="detail-line" data-two="true">
      <span className="detail-icon">
        <Clock3 size={16} />
      </span>
      <p className="detail-fact">
        <strong>{days(start.date, end.date)}</strong>
        <span>
          {timed === checks.length
            ? localHours(start, end) +
              " · " +
              elapsedTime(sure(firstOf(checks).time).start, sure(last.time).end) +
              " in total"
            : timed
              ? "Times pending"
              : "Anytime"}
        </span>
      </p>
    </div>
  );
}

export function SeveralLegs({
  saved,
  draft,
  openLegs,
  problem,
  list,
  window,
  form,
  disabled,
  removeLeg,
  remove,
}: {
  saved: Trip;
  draft: Legs;
  openLegs: OpenLegs;
  problem: Problems;
  list: RefObject<HTMLOListElement | null>;
  window: OpenWindow<TransportWindowName>;
  form: Pick<TransportWindowProps, "placed" | "save" | "saveMode" | "person" | "unsaved">;
  disabled: boolean;
  removeLeg: (id: LegId) => void;
  remove?: () => void;
}) {
  const { trip, legs, checks, typed } = draft;
  return (
    <div className="detail-lines">
      <Total legs={legs} checks={checks} />
      <LineHeading words="Legs" />
      <LegCards
        legs={legs}
        checks={checks}
        openLegs={openLegs}
        problem={problem}
        list={list}
        disabled={disabled}
      >
        {(id) => (
          <LegForm
            draft={draft.editing(id)}
            saved={saved}
            wrong={problem.part === id ? problem.field : undefined}
            disabled={disabled}
            remove={removeLeg}
          />
        )}
      </LegCards>
      <div className="detail-actions">
        <DetailAction
          icon={Plus}
          words="Add connection"
          disabled={disabled}
          onClick={() => openLegs.add(lastOf(legs).id)}
        />
      </div>
      <Nights trip={trip} legs={legs} checks={checks} changed={form.placed && typed} />
      <TravelersLine
        trip={trip}
        window={window}
        disabled={disabled}
        form={{ ...form, trip, legs, close: window.close }}
        checks={checks}
      />
      {remove && <RemoveLine words="Remove from itinerary" disabled={disabled} remove={remove} />}
    </div>
  );
}
