import { useId, type ReactNode } from "react";
import { CheckCheck, Pencil } from "lucide-react";
import { MAX_SUGGESTED_DURATION, type SavedActivity, type Trip } from "@/lib/model";
import { categoryNames } from "./Forms";
import { subcategories } from "./itemIcons";
import { labels, type ActivityEdits, type Field, type Values } from "./useActivityEdits";
import { WebsiteLink } from "./WebsiteLink";

/** Where the fields read and write: the saved activity itself, or a form's draft. */
export type FieldSource = {
  values: (activity: SavedActivity) => Values;
  change: (activity: SavedActivity, field: Field, value: string) => void;
  draft: (id: string) => { invalid?: Field; changes?: Partial<Values> } | undefined;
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
        ? "Duration (min)"
        : field === "activityNotes"
          ? activity.kind === "hotel" ? "Hotel notes" : "Notes · shared across visits"
          : labels[field];
  const invalid = edits.draft(activity.id)?.invalid === field;
  const props = {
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
              ? "Name"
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
      </span>
      {control}
    </label>
  );
}

/** Every field an activity or hotel has besides its name, in one order everywhere. */
export function ActivityFieldSet({
  trip,
  activity,
  edits,
  interest,
}: FieldProps & { interest?: ReactNode }) {
  const values = edits.values(activity);
  const changes = edits.draft(activity.id)?.changes;
  const tags = values.tags.split(",").map((s) => s.trim()).filter(Boolean);
  const field = (field: Field) => <ActivityField {...{ field, trip, activity, edits }} />;
  return (
    <>
      <div className="fields">
        {field("region")}
        {field("subRegion")}
      </div>
      {activity.kind === "hotel" ? <>
        {field("subcategory")}
        <div className="fields">{field("policyIn")}{field("policyOut")}</div>
        <small>Hotel’s policy, not your times</small>
      </> : <>
        <div className="fields">
          {field("category")}
          {field("subcategory")}
        </div>
        <div className="fields">
          {field("duration")}
          {interest}
        </div>
        <small>For new visits</small>
      </>}
      {field("location")}
      {field("activityNotes")}
      <details open={!!activity.website || !!changes?.url || !!activity.categoryIds.length || !!changes?.tags}>
        <summary>Website & custom categories</summary>
        <div className="extra">
          {field("url")}
          <WebsiteLink url={values.url} />
          {field("tags")}
          {trip.categories.length > 0 && (
            <div className="buttons">
              {trip.categories.map((c) => {
                const selected = tags.includes(c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="filter-chip"
                    aria-pressed={selected}
                    onClick={() =>
                      edits.change(
                        activity,
                        "tags",
                        (selected ? tags.filter((n) => n !== c.name) : [...tags, c.name]).join(", "),
                      )
                    }
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </details>
    </>
  );
}

export function SaveFeedback({
  activity,
  edits,
  busy,
}: { activity: SavedActivity; edits: ActivityEdits; busy: boolean }) {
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
              .map(
                (k) =>
                  labels[k as Field] + " — " + (edits.savedValues(activity)[k as Field] || "empty"),
              )
              .join(", ")}
          </div>
        )}
        <div className="buttons">
          {!d.invalid && <button className="outline-new" disabled={busy} onClick={() => edits.retry(activity)}>
            {d.conflict ? "Keep mine" : "Retry"}
          </button>}
          <button
            className="outline-new"
            disabled={busy}
            onClick={() => edits.discard(activity.id)}
          >
            {d.conflict ? "Use theirs" : "Discard edits"}
          </button>
        </div>
      </div>
    );
  return (
    <div className="activity-feedback" role="status">
      {d ? <Pencil size={14} /> : <CheckCheck size={16} />}
      {d ? (busy ? "Saving…" : "Editing…") : (receipt?.message ?? "Changes save automatically")}
    </div>
  );
}
