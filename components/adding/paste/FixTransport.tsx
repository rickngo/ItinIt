"use client";

import { useState } from "react";
import type { Trip } from "@/lib/model";
import { withArrivalDay } from "../../transport/arrivalDay";
import type { LegCheck } from "../../transport/inspectLegs";
import type { LegDraft } from "../../transport/transportDraft";
import { serviceLabels } from "../../transport/ModeFields";
import { ZoneFields } from "../../transport/LegFields";
import { TransportKinds } from "../TransportKinds";
import { TransportRoute } from "../../transport/TransportRoute";
import type { FoundTransport } from "./found";
import { zoneUnsure } from "./foundChecks";

type ChangeFound = (update: (found: FoundTransport) => FoundTransport) => void;

export function FixTransport({
  trip,
  found,
  check,
  change,
  recognize,
}: {
  trip: Trip;
  found: FoundTransport;
  check: LegCheck;
  change: ChangeFound;
  recognize: ChangeFound;
}) {
  const { leg, modeKnown } = found;
  const [askZones] = useState(() => zoneUnsure(found));
  const changeLeg = (update: (leg: LegDraft) => LegDraft) =>
    change((now) => ({ ...now, leg: withArrivalDay(now.leg, update(now.leg)) }));
  const recognizeLeg = (update: (leg: LegDraft) => LegDraft) =>
    recognize((now) => ({ ...now, leg: update(now.leg) }));
  const draft = { trip, leg, check, change: changeLeg, recognize: recognizeLeg };
  const type = leg.mode.type ?? "";
  return (
    <div className="form add-fields add-transport">
      <TransportRoute draft={draft} />
      {askZones && type !== "Flight" && <ZoneFields draft={draft} />}
      <TransportKinds
        draft={draft}
        chosen={modeKnown ? leg.mode : null}
        picked={() => change((now) => ({ ...now, modeKnown: true }))}
      />
      <div className="fields">
        <label>
          {serviceLabels[type] || "Service"}
          <input
            autoComplete="off"
            value={leg.service}
            onChange={(event) => {
              const service = event.target.value;
              changeLeg((now) => ({ ...now, service }));
            }}
          />
        </label>
        <label>
          Confirmation number
          <input
            autoComplete="off"
            value={leg.reference}
            onChange={(event) => {
              const reference = event.target.value;
              changeLeg((now) => ({ ...now, reference }));
            }}
          />
        </label>
      </div>
    </div>
  );
}
