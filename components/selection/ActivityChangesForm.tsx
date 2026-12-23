"use client";

import { useMemo, useState } from "react";
import { MAX_SUGGESTED_DURATION, type Trip } from "@/lib/model";
import { type ActivityChanges, editActivities, personalEdit } from "@/lib/planning";
import { Dialog } from "../ui/Dialog";
import { subcategories } from "../ui/itemIcons";
import { categoryNames } from "../ui/items";
import { ConfirmChange, Lines } from "./ConfirmChange";

export type EditProps = {
  base: Trip;
  ids: string[];
  busy: boolean;
  close: () => void;
  save: (next: Trip, label: string, guard: string[]) => Promise<void>;
  error: string;
};

export function ActivityChangesForm({ base, ids, busy, close, save, error }: EditProps) {
  const [fields, set] = useState<ActivityChanges>({});
  const activities = base.activities.filter((a) => ids.includes(a.id));
  const kinds = new Set(activities.map((a) => a.kind));
  const kind = fields.category ?? (kinds.size === 1 ? activities[0]!.kind : undefined);
  const general = activities.some((a) => fields.category && a.kind !== fields.category && a.subcategory);
  const next = useMemo(() => {
    try {
      return editActivities(base, ids, fields);
    } catch {
      return;
    }
  }, [base, ids, fields]);
  const valid = next && personalEdit(base, next, "Activities");
  const text = (key: "region" | "subRegion", label: string, choices: string[]) => (
    <div>
      <label>
        {label}
        <input
          list={"group-" + key}
          placeholder={fields[key] === undefined ? "Keep current" : "Clear value"}
          value={fields[key] ?? ""}
          onChange={(e) => set({ ...fields, [key]: e.target.value || undefined })}
          disabled={fields[key] === ""}
        />
      </label>
      <datalist id={"group-" + key}>
        {choices.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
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
                    category: (e.target.value as ActivityChanges["category"]) || undefined,
                    subcategory: undefined,
                  })
                }
              >
                <option value="">Keep current</option>
                <option value="activity">{categoryNames.activity}</option>
                <option value="food">{categoryNames.food}</option>
              </select>
            </label>
            <label>
              Subcategory
              <select
                aria-label="Subcategory"
                value={fields.subcategory ?? "keep"}
                onChange={(e) =>
                  set({ ...fields, subcategory: e.target.value === "keep" ? undefined : e.target.value })
                }
              >
                <option value="keep">{general ? "General if changed" : "Keep current"}</option>
                <option value="">General</option>
                {kind && subcategories[kind].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          {!kind && <p>Choose a category to see its subcategories.</p>}
          {general && fields.subcategory === undefined && (
            <p>Changing category resets that activity’s subcategory to General.</p>
          )}
          {base.categories.length > 0 && (
            <label>
              Add custom category
              <select
                value={fields.customCategory ?? ""}
                onChange={(e) => set({ ...fields, customCategory: e.target.value || undefined })}
              >
                <option value="">Keep current</option>
                {base.categories.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="fields">
            {text(
              "region",
              "Region",
              base.regions.map((r) => r.name),
            )}
            {text("subRegion", "Subregion", [
              ...new Set(base.activities.flatMap((a) => (a.subRegion ? [a.subRegion] : []))),
            ])}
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
          error={!next ? "Use 1 to 1,439 whole minutes." : error}
          submit={() => next && save(next, "Edit " + ids.length + " activities", ids)}
        />
      </div>
    </Dialog>
  );
}
