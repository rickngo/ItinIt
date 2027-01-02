import { type ActivityId, MAX_SUGGESTED_DURATION, type SavedActivity, type Trip } from "@/lib/model";
import { categoryNames } from "../ui/items";
import { keysOf } from "@/lib/keysOf";
import { mapConfigured } from "@/lib/map/key";
import { AddressField } from "../map/AddressField";
import { areaOf } from "../map/chosenPlace";
import { AreaField } from "./AreaField";
import { type AreaPart, areaPrompts } from "./areaPrompt";
import { SubcategorySelect } from "./SubcategorySelect";
import { kindOf, type Field, labels, type Values } from "./activityValues";
import type { ActivityEdits } from "./useActivityEdits";

export type FieldSource = {
  values: (activity: SavedActivity) => Values;
  change: (activity: SavedActivity, changes: Partial<Values>, complete?: boolean) => void;
  draft: (id: ActivityId) => { invalid?: Field } | undefined;
};

export type FieldProps = {
  trip: Trip;
  activity: SavedActivity;
  edits: FieldSource;
};

export function ActivityField({
  trip,
  activity,
  edits,
  field,
  inline,
  first,
}: FieldProps & {
  field: Field;
  inline?: boolean;
  first?: AreaPart;
}) {
  const values = edits.values(activity);
  const label = inline
    ? labels[field] + " for " + activity.name
    : field === "title"
      ? "Name"
      : field === "duration"
        ? labels.duration + " (min)"
        : field === "activityNotes" && activity.kind === "stay"
          ? "Notes about the place"
          : labels[field];
  const invalid = edits.draft(activity.id)?.invalid === field;
  const problem = {
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? "field-error-" + activity.id : undefined,
  };
  if (field === "region" || field === "subRegion")
    return (
      <AreaField
        {...{ trip, field, label }}
        region={values.region}
        subRegion={values.subRegion}
        hideLabel={inline}
        input={{
          ...problem,
          placeholder: inline ? areaPrompts[field] : "Optional",
          "data-autofocus": first === field || undefined,
        }}
        onChange={(area, complete) => {
          edits.change(activity, area, complete);
        }}
      />
    );
  const props = {
    ...problem,
    "data-field": field,
    "aria-label": label,
    value: values[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      edits.change(activity, { [field]: e.target.value }),
  };
  if (field === "location" && mapConfigured)
    return (
      <AddressField
        {...{ trip, label }}
        value={values.location}
        input={{ ...problem, placeholder: "Optional" }}
        type={(text) => edits.change(activity, { location: text })}
        choose={({ name: _, ...place }) => {
          edits.change(activity, { ...place, spot: "", ...areaOf(place, values) }, true);
        }}
      />
    );
  const control =
    field === "category" ? (
      <select {...props}>
        <option value="activity">{categoryNames.activity}</option>
        <option value="food">{categoryNames.food}</option>
      </select>
    ) : field === "subcategory" ? (
      <SubcategorySelect
        {...problem}
        data-field={field}
        aria-label={label}
        trip={trip}
        category={kindOf(values.category)}
        chosen={values.subcategory}
        change={(name = "") => edits.change(activity, { subcategory: name })}
      />
    ) : field === "activityNotes" ? (
      <textarea {...props} rows={3} placeholder="What’s worth remembering?" />
    ) : field === "duration" ? (
      <input
        {...props}
        type="number"
        min={1}
        max={MAX_SUGGESTED_DURATION}
        placeholder={inline ? "—" : "Optional"}
      />
    ) : (
      <input
        {...props}
        required={field === "title"}
        type={field === "url" ? "url" : field.startsWith("policy") ? "time" : "text"}
        placeholder={
          field === "title"
            ? "Name"
            : inline
              ? "—"
              : field === "cancellationPolicy"
                ? "e.g. Free until 48h before"
                : "Optional"
        }
      />
    );
  if (inline) return control;
  return (
    <label>
      <span>
        {label}
        {field === "title" && <span className="required-mark" />}
      </span>
      {control}
    </label>
  );
}

function theirValues(changes: Partial<Values>, theirs: Values) {
  const withAddress = changes.location !== undefined;
  return keysOf(changes)
    .filter((field) => field !== "placeId" && !(field === "spot" && withAddress))
    .map((field) => {
      const value = field === "spot" ? theirs.spot && "set by hand" : theirs[field];
      return labels[field] + " — " + (value || "empty");
    })
    .join(", ");
}

export function EditProblem({
  activity,
  edits,
  busy,
}: {
  activity: SavedActivity;
  edits: ActivityEdits;
  busy: boolean;
}) {
  const d = edits.draft(activity.id);
  return (
    d?.error && (
      <div className="activity-problem" role="alert">
        <span id={"field-error-" + activity.id}>{d.error}</span>
        {d.conflict && <div>Theirs · {theirValues(d.changes, edits.savedValues(activity))}</div>}
        <div className="buttons">
          {!d.invalid && !d.final && (
            <button className="outline-new" disabled={busy} onClick={() => edits.retry(activity)}>
              {d.conflict ? "Keep mine" : "Retry"}
            </button>
          )}
          <button className="outline-new" disabled={busy} onClick={() => edits.discard(activity.id)}>
            {d.conflict ? "Use theirs" : "Discard edits"}
          </button>
        </div>
      </div>
    )
  );
}
