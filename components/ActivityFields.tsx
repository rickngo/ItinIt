import { useId } from "react";
import { CheckCheck, Pencil, Undo2 } from "lucide-react";
import { MAX_SUGGESTED_DURATION, type SavedActivity, type Trip } from "@/lib/model";
import { categoryNames } from "./Forms";
import { subcategories } from "./itemIcons";
import { labels, type ActivityEdits, type Field } from "./useActivityEdits";

export type FieldProps = {
  trip: Trip;
  activity: SavedActivity;
  edits: ActivityEdits;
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
      ? activity.kind === "hotel" ? "Name" : "Activity name"
      : field === "duration"
        ? "Duration (min)"
        : field === "activityNotes"
          ? activity.kind === "hotel" ? "Hotel notes" : "Notes · shared across visits"
          : labels[field];
  const props = {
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
      : field === "tags"
        ? trip.categories.map((c) => c.name)
        : [];
  const options = subcategories[values.category === "hotel" ? "hotel" : values.category === "food" ? "food" : "activity"];
  const control =
    field === "category" ? (
      <select
        {...props}
        onChange={(event) => {
          const choice = trip.categories.find((c) => "tag:" + c.id === event.target.value);
          if (!choice) return props.onChange(event);
          const existing = values.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          edits.change(activity, "tags", [...new Set([...existing, choice.name])].join(", "));
        }}
      >
        <option value="activity">{categoryNames.activity}</option>
        <option value="food">{categoryNames.food}</option>
        {trip.categories.length > 0 && (
          <optgroup label="Add custom category">
            {trip.categories.map((c) => (
              <option key={c.id} value={"tag:" + c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        )}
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
      <input {...props} type="number" min={1} max={MAX_SUGGESTED_DURATION} placeholder="60" />
    ) : (
      <>
        <input
          {...props}
          required={field === "title"}
          type={field === "url" ? "url" : field.startsWith("policy") ? "time" : "text"}
          list={suggestions.length ? id : undefined}
          placeholder={
            field === "title"
              ? activity.kind === "hotel" ? "Name" : "Activity name"
              : inline
                ? "—"
                : field === "tags"
                  ? "Separate with commas"
                  : "Optional"
          }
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
        {field !== "category" && field !== "subcategory" && <Pencil size={12} aria-hidden />}
      </span>
      {control}
    </label>
  );
}

export function SaveFeedback({
  activity,
  edits,
  busy,
}: Omit<FieldProps, "trip"> & { busy: boolean }) {
  const d = edits.draft(activity.id);
  const receipt = edits.receipt?.id === activity.id ? edits.receipt : undefined;
  if (d?.error)
    return (
      <div className="activity-problem" role="alert">
        {d.error}
        {d.conflict && (
          <div>
            Latest saved values ·{" "}
            {Object.keys(d.changes)
              .map(
                (k) =>
                  labels[k as Field] + " — " + (edits.savedValues(activity)[k as Field] || "empty"),
              )
              .join(", ")}
          </div>
        )}
        <div className="buttons">
          <button className="outline-new" disabled={busy} onClick={() => edits.retry(activity)}>
            {d.conflict ? "Apply my edits" : "Retry"}
          </button>
          <button
            className="outline-new"
            disabled={busy}
            onClick={() => edits.discard(activity.id)}
          >
            Discard edits
          </button>
        </div>
      </div>
    );
  return (
    <div className="activity-feedback" role="status">
      {d ? <Pencil size={14} /> : <CheckCheck size={16} />}
      {d ? (busy ? "Saving…" : "Editing…") : (receipt?.message ?? "Changes save automatically")}
      {!d && receipt && (
        <button
          type="button"
          disabled={busy}
          className="activity-link"
          onClick={() => edits.undo(activity)}
        >
          <Undo2 size={13} /> Undo
        </button>
      )}
    </div>
  );
}
