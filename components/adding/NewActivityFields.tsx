"use client";

import type { ActivityType } from "@/lib/suggestedType";
import { TypePicker } from "../library/TypePicker";
import { ClockTimes, DayField } from "../visits/TimeFields";
import type { VisitFormState } from "../visits/useVisitForm";
import { addTo } from "../visits/visitLabels";
import { WindowActions } from "./WindowForm";

export function NewActivityFields({
  form,
  planned,
  type,
  changeType,
  openDetails,
}: {
  form: VisitFormState;
  planned: boolean;
  type: ActivityType;
  changeType: (type: ActivityType) => void;
  openDetails: () => void;
}) {
  return (
    <div className="form add-fields">
      {planned && (
        <div className="fields add-when">
          <DayField form={form} />
          <ClockTimes form={form} />
        </div>
      )}
      <TypePicker
        trip={form.trip}
        among={["activity", "food"]}
        chosen={type}
        change={changeType}
        pick={changeType}
      />
      <WindowActions words={planned ? addTo(form.date) : "Save activity"} openDetails={openDetails} />
    </div>
  );
}
