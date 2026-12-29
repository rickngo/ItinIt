import { MAX_SUGGESTED_DURATION, type SavedActivity, type Trip } from "@/lib/model";
import { categoryNames } from "../ui/items";
import { subcategories } from "../ui/marks/itemIcons";
import { AreaField } from "./AreaField";
import { type AreaPart, areaPrompts } from "./areaPrompt";
import { type ActivityEdits, type Field, labels, type Values } from "./useActivityEdits";

export type FieldSource = {
  values: (activity: SavedActivity) => Values;
  change: (activity: SavedActivity, field: Field, value: string, complete?: boolean) => void;
  draft: (id: string) => { invalid?: Field } | undefined;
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
          for (const [name, value] of Object.entries(area))
            edits.change(activity, name as Field, value, complete);
        }}
      />
    );
  const props = {
    ...problem,
    "data-field": field,
    "aria-label": label,
    value: values[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      edits.change(activity, field, e.target.value),
  };
  const options =
    subcategories[values.category === "stay" ? "stay" : values.category === "food" ? "food" : "activity"];
  const control =
    field === "category" ? (
      <select {...props}>
        <option value="activity">{categoryNames.activity}</option>
        <option value="food">{categoryNames.food}</option>
      </select>
    ) : field === "subcategory" ? (
      <select {...props}>
        <option value="">General</option>
        {[...new Set([...options, values.subcategory])].filter(Boolean).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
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
        placeholder={field === "title" ? "Name" : inline ? "—" : "Optional"}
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
        {d.conflict && (
          <div>
            Theirs ·{" "}
            {Object.keys(d.changes)
              .map((k) => labels[k as Field] + " — " + (edits.savedValues(activity)[k as Field] || "empty"))
              .join(", ")}
          </div>
        )}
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
