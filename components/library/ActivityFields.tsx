import { type ReactNode, useId, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { MAX_SUGGESTED_DURATION, type SavedActivity, type Trip } from "@/lib/model";
import { categoryNames } from "../ui/items";
import { subcategories } from "../ui/itemIcons";
import { WebsiteLink } from "../ui/WebsiteLink";
import { type ActivityEdits, type Field, labels, type Values } from "./useActivityEdits";

/** Where the fields read and write: the saved activity itself, or a form's draft. */
export type FieldSource = {
  values: (activity: SavedActivity) => Values;
  change: (activity: SavedActivity, field: Field, value: string) => void;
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
  const id = useId();
  const values = edits.values(activity);
  const label = inline
    ? labels[field] + " for " + activity.name
    : field === "title"
      ? "Name"
      : field === "duration"
        ? labels.duration + " (min)"
        : field === "activityNotes"
          ? activity.kind === "hotel"
            ? "Hotel notes"
            : "Notes · shared across visits"
          : labels[field];
  const invalid = edits.draft(activity.id)?.invalid === field;
  const props = {
    "data-field": field,
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? "field-error-" + activity.id : undefined,
    "aria-label": label,
    value: values[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      edits.change(activity, field, e.target.value),
  };
  const region = field === "region";
  const suggestions = region
    ? trip.regions.map((r) => r.name)
    : field === "subRegion"
      ? [...new Set(trip.activities.flatMap((a) => (a.subRegion ? [a.subRegion] : [])))]
      : [];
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
      <>
        <input
          {...props}
          required={field === "title"}
          type={field === "url" ? "url" : field.startsWith("policy") ? "time" : "text"}
          list={suggestions.length ? id : undefined}
          placeholder={field === "title" ? "Name" : inline ? "—" : "Optional"}
        />
        {suggestions.length > 0 && (
          <datalist id={id}>
            {suggestions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
      </>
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

/** Every field an activity or hotel has besides its name, in one order everywhere. */
export function ActivityFieldSet({ trip, activity, edits, interest }: FieldProps & { interest?: ReactNode }) {
  const values = edits.values(activity);
  const invalid = edits.draft(activity.id)?.invalid === "duration";
  // Emptying the field leaves the section open, so nothing jumps.
  const [more, setMore] = useState(!!values.duration);
  const field = (field: Field) => <ActivityField {...{ field, trip, activity, edits }} />;
  return (
    <>
      <div className="fields">
        {field("region")}
        {field("subRegion")}
      </div>
      {activity.kind === "hotel" ? (
        <>
          {field("subcategory")}
          <div className="fields">
            {field("policyIn")}
            {field("policyOut")}
          </div>
          <small>Hotel’s policy, not your times</small>
        </>
      ) : (
        <>
          <div className="fields">
            {field("category")}
            {field("subcategory")}
          </div>
          {interest}
        </>
      )}
      {field("location")}
      {field("activityNotes")}
      {field("url")}
      <WebsiteLink url={values.url} />
      {activity.kind !== "hotel" && (
        <details open={more || invalid} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>More</summary>
          <div className="extra">{field("duration")}</div>
        </details>
      )}
    </>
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
  if (d?.error)
    return (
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
    );
  return (
    <div className="activity-feedback" role="status">
      {d ? <Pencil size={14} /> : <Check size={16} />}
      {d ? "Editing…" : (receipt?.message ?? "Changes save automatically")}
    </div>
  );
}
