"use client";

import { Plus, X } from "lucide-react";
import { newId, type Item, type Trip } from "@/lib/model";

export default function Options({
  item,
  activities,
  onChange,
}: {
  item: Item;
  activities: Trip["activities"];
  onChange: (item: Item) => void;
}) {
  const options = item.options ?? [];
  const saved = new Map(activities.map((activity) => [activity.id, activity]));
  const available = activities.filter(
    (activity) =>
      activity.kind !== "hotel" &&
      !options.some((option) => option.id === activity.id),
  );

  function remove(id: string) {
    onChange({
      ...item,
      options: options.filter((option) => option.id !== id),
      primaryOptionId:
        item.primaryOptionId === id ? null : item.primaryOptionId,
      bookedActivityId:
        item.bookedActivityId === id ? undefined : item.bookedActivityId,
      bookingReference:
        item.bookedActivityId === id ? undefined : item.bookingReference,
    });
  }

  function addSaved(id: string) {
    const activity = saved.get(id);
    if (activity)
      onChange({
        ...item,
        options: [...options, { id, title: activity.name }],
      });
  }

  return (
    <section className="extra" aria-label="Alternatives">
      {options.map((option, index) => {
        const activity = saved.get(option.id);
        return (
          <div key={option.id} className="fields">
            <label>
              {"Option " + (index + 1)}
              <input
                value={activity?.name ?? option.title}
                readOnly={Boolean(activity)}
                required
                onChange={(event) =>
                  onChange({
                    ...item,
                    options: options.map((entry) =>
                      entry.id === option.id
                        ? { ...entry, title: event.target.value }
                        : entry,
                    ),
                  })
                }
              />
            </label>
            <button
              type="button"
              className="icon"
              onClick={() => remove(option.id)}
              aria-label={"Remove " + (option.title || "option " + (index + 1))}
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
      {available.length > 0 && (
        <label>
          Add a saved activity
          <select value="" onChange={(event) => addSaved(event.target.value)}>
            <option value="">Choose activity</option>
            {available.map((activity) => (
              <option key={activity.id} value={activity.id}>
                {activity.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        className="outline-new"
        onClick={() =>
          onChange({
            ...item,
            options: [...options, { id: newId(), title: "" }],
          })
        }
      >
        <Plus size={15} aria-hidden="true" /> Add a new option
      </button>
      {options.length > 0 && (
        <label>
          Primary choice
          <select
            value={item.primaryOptionId ?? ""}
            onChange={(event) =>
              onChange({ ...item, primaryOptionId: event.target.value || null })
            }
          >
            <option value="">Undecided</option>
            {options.map((option, index) => (
              <option key={option.id} value={option.id}>
                {option.title || "Option " + (index + 1)}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
