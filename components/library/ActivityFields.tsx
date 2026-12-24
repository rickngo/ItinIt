import { Check, Pencil } from "lucide-react";
import { MAX_SUGGESTED_DURATION, type SavedActivity, type Trip } from "@/lib/model";
import { categoryNames } from "../ui/items";
import { subcategories } from "../ui/itemIcons";
import { WebsiteLink } from "../ui/WebsiteLink";
import { AreaField } from "./AreaField";
import { type ActivityEdits, type Field, labels, type Values } from "./useActivityEdits";

/** Where the fields read and write: the saved activity itself, or a form's draft. */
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
}: FieldProps & {
  field: Field;
  inline?: boolean;
}) {
  const values = edits.values(activity);
  const label = inline
    ? labels[field] + " for " + activity.name
    : field === "title"
      ? "Name"
      : field === "duration"
        ? labels.duration + " (min)"
        : field === "activityNotes" && activity.kind === "hotel"
          ? "Hotel notes"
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
        placeholder={inline ? "—" : "Optional"}
        hideLabel={inline}
        input={problem}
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
    subcategories[values.category === "hotel" ? "hotel" : values.category === "food" ? "food" : "activity"];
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

/** Every field a hotel has besides its name, in one order everywhere. */
export function HotelFieldSet({ trip, activity, edits }: FieldProps) {
  const field = (field: Field) => <ActivityField {...{ field, trip, activity, edits }} />;
  return (
    <>
      <div className="fields">
        {field("region")}
        {field("subRegion")}
      </div>
      {field("subcategory")}
      <div className="fields">
        {field("policyIn")}
        {field("policyOut")}
      </div>
      <small>Hotel’s policy, not your times</small>
      {field("location")}
      {field("activityNotes")}
      {field("url")}
      <WebsiteLink url={edits.values(activity).url} />
    </>
  );
}

/** What went wrong with an edit, and what can be done about it. */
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
          {!d.invalid && (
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

export function SaveFeedback({
  activity,
  edits,
  busy,
}: {
  activity: SavedActivity;
  edits: ActivityEdits;
  busy: boolean;
}) {
  const d = edits.draft(activity.id);
  const receipt = edits.receipt?.id === activity.id ? edits.receipt : undefined;
  if (d?.error) return <EditProblem activity={activity} edits={edits} busy={busy} />;
  return (
    <div className="activity-feedback" role="status">
      {d ? <Pencil size={14} /> : <Check size={16} />}
      {d ? "Editing…" : (receipt?.message ?? "Changes save automatically")}
    </div>
  );
}
