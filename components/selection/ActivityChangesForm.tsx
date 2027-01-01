"use client";

import { useState } from "react";
import {
  type SelectedId,
  MAX_SUGGESTED_DURATION,
  sameName,
  suggestedDurations,
  type Trip,
} from "@/lib/model";
import { type ActivityChanges, editActivities, personalEdit } from "@/lib/planning";
import { AreaField } from "../library/AreaField";
import { SubcategorySelect } from "../library/SubcategorySelect";
import { Dialog } from "../ui/windows/Dialog";
import { categoryNames } from "../ui/items";
import { ConfirmChange, Lines } from "./ConfirmChange";
import { firstOf } from "@/lib/sure";
import { chosen } from "../ui/fields/chosen";

export type EditProps = {
  base: Trip;
  ids: SelectedId[];
  busy: boolean;
  close: () => void;
  save: (next: Trip, label: string, guard: string[]) => Promise<void>;
  error: string;
};

function edited(base: Trip, ids: SelectedId[], fields: ActivityChanges) {
  try {
    return editActivities(base, ids, fields);
  } catch {
    return;
  }
}

const categories = ["activity", "food"] as const;
const categoryChoices = ["", ...categories] as const;

export function ActivityChangesForm({ base, ids, busy, close, save, error }: EditProps) {
  const [entered, set] = useState<ActivityChanges>({});
  const activities = base.activities.filter((a) => ids.includes(a.id));
  const [first = "", ...others] = activities.map((a) => a.region ?? "");
  const region = entered.region ?? (others.every((other) => sameName(other, first)) ? first : "");
  const fields = region || !entered.subRegion ? entered : { ...entered, subRegion: undefined };
  const kinds = new Set(activities.map((a) => a.kind));
  const kind = fields.category ?? (kinds.size === 1 ? firstOf(activities).kind : undefined);
  const general = activities.some((a) => fields.category && a.kind !== fields.category && a.subcategory);
  const next = edited(base, ids, fields);
  const valid = next && personalEdit(base, next, "Activities");
  const text = (key: "region" | "subRegion", label: string) => (
    <div>
      <AreaField
        trip={base}
        field={key}
        label={label}
        region={region}
        subRegion={fields.subRegion ?? ""}
        onChange={(area) =>
          set({
            ...fields,
            ...("region" in area ? { region: area.region || undefined } : {}),
            ...("subRegion" in area ? { subRegion: area.subRegion || undefined } : {}),
          })
        }
        input={{
          placeholder: fields[key] === undefined ? "Keep current" : "Clear value",
          disabled: fields[key] === "",
        }}
      />
      <label className="check clear-choice">
        <input
          type="checkbox"
          aria-label={"Clear " + label.toLowerCase()}
          checked={fields[key] === ""}
          onChange={(e) => set({ ...fields, [key]: e.target.checked ? "" : undefined })}
        />{" "}
        Clear {label.toLowerCase()}
      </label>
    </div>
  );
  return (
    <Dialog title={"Edit " + ids.length + (ids.length === 1 ? " activity" : " activities")} onClose={close}>
      <div className="form group-edit">
        <div className="group-body" inert={busy}>
          <details>
            <summary>Selected activities · {ids.length}</summary>
            <Lines rows={activities.map((a) => a.name)} />
          </details>
          <div className="fields">
            <label>
              Category
              <select
                data-autofocus
                aria-label="Category"
                value={fields.category ?? ""}
                onChange={(e) =>
                  set({
                    ...fields,
                    category: chosen(e, categoryChoices) || undefined,
                    subcategory: undefined,
                  })
                }
              >
                <option value="">Keep current</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {categoryNames[name]}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="edit-subcategory">
              Subcategory
              <SubcategorySelect
                id="edit-subcategory"
                aria-label="Subcategory"
                trip={base}
                category={kind}
                chosen={fields.subcategory}
                live
                keep={general ? "General if changed" : "Keep current"}
                change={(subcategory) => set({ ...fields, subcategory })}
              />
            </label>
          </div>
          {!kind && <p>Choose a category to see its subcategories.</p>}
          {general && fields.subcategory === undefined && (
            <p>Changing category resets that activity’s subcategory to General.</p>
          )}
          <div className="fields">
            {text("region", "Region")}
            {text("subRegion", "Subregion")}
          </div>
          <details>
            <summary>More</summary>
            <div className="extra">
              <label>
                Usual duration (min)
                <input
                  type="number"
                  min={1}
                  max={MAX_SUGGESTED_DURATION}
                  value={fields.duration ?? ""}
                  disabled={fields.duration === null}
                  placeholder={fields.duration === null ? "Clear value" : "Keep current"}
                  onChange={(e) =>
                    set({ ...fields, duration: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
              </label>
              <label className="check clear-choice">
                <input
                  type="checkbox"
                  checked={fields.duration === null}
                  onChange={(e) => set({ ...fields, duration: e.target.checked ? null : undefined })}
                />{" "}
                Clear usual duration
              </label>
            </div>
          </details>
          <p>Existing visits keep their times, notes and bookings.</p>
        </div>
        <ConfirmChange
          button="Apply changes"
          disabled={busy || !valid}
          close={close}
          error={!next ? "Use " + suggestedDurations + "." : error}
          submit={() => next && save(next, "Edit " + ids.length + " activities", ids)}
        />
      </div>
    </Dialog>
  );
}
