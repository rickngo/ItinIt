"use client";

import { RequiredLabel } from "./RequiredLabel";
import { Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { newId, type Item, type Trip } from "@/lib/model";
import "./options.css";

export type OptionDecision =
  { kind: "choose"; chosenId: string } | { kind: "remove"; optionId: string };

export function optionBooking(item: Item, id: string) {
  if (item.bookedActivityId === id) {
    return { activityId: id, reference: item.bookingReference, ticketTime: item.ticketTime };
  }
  return item.optionBookings?.find((booking) => booking.activityId === id);
}

export default function Options({
  item,
  activities,
  onChange,
  onChoose,
  onRemove,
  renderInterest,
}: {
  item: Item;
  activities: Trip["activities"];
  renderInterest: (id: string, name?: string) => ReactNode;
  onChange: (item: Item) => void;
  onChoose: (id: string | null) => void;
  onRemove: (id: string) => void;
}) {
  const options = item.options ?? [];
  const saved = new Map(activities.map((activity) => [activity.id, activity]));
  const existing = new Map(
    activities
      .filter((activity) => activity.kind !== "hotel")
      .map((activity) => [
        activity.id,
        { id: activity.id, title: activity.name },
      ]),
  );
  for (const option of item.libraryOnlyOptions ?? []) {
    if (!existing.has(option.id)) existing.set(option.id, option);
  }
  const available = [...existing.values()].filter(
    (activity) => !options.some((option) => option.id === activity.id),
  );

  function addSaved(id: string) {
    const activity = existing.get(id);
    if (activity) {
      onChange({
        ...item,
        options: [...options, activity],
        libraryOnlyOptions: item.libraryOnlyOptions?.filter(
          (option) => option.id !== id,
        ),
      });
    }
  }

  return (
    <section className="extra" aria-label="Alternatives">
      {options.map((option, index) => {
        const activity = saved.get(option.id);
        return (
          <div key={option.id} className="fields">
            <label>
              {activity ? `Option ${index + 1}` : <RequiredLabel>Option {index + 1}</RequiredLabel>}
              <input
                value={activity?.name ?? option.title}
                readOnly={Boolean(activity)}
                required={!activity}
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
              onClick={() => onRemove(option.id)}
              aria-label={"Remove " + (option.title || "option " + (index + 1))}
            >
              <X size={16} />
            </button>
            {activity &&
              (activity.kind === "activity" || activity.kind === "food") &&
              renderInterest(activity.id, activity.name)}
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
                {activity.title}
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
          Chosen
          <select
            value={item.primaryOptionId ?? ""}
            onChange={(event) => onChoose(event.target.value || null)}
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

export function OptionReview({
  decision,
  item,
  onCancel,
  onConfirm,
}: {
  decision: OptionDecision;
  item: Item;
  onCancel: () => void;
  onConfirm: (removeIds: string[]) => void;
}) {
  const [removeIds, setRemoveIds] = useState<string[]>([]);
  const options = item.options ?? [];
  const choosing = decision.kind === "choose";
  const remaining = options.filter((option) =>
    choosing
      ? option.id !== decision.chosenId
      : option.id === decision.optionId,
  );
  const place = item.title.trim() || "this slot";
  const question = choosing
    ? remaining.length === 1
      ? `Keep ${remaining[0].title.trim() || "the other option"} as a backup for ${place}?`
      : `Which alternatives should stay as backups for ${place}?`
    : `Remove ${remaining[0]?.title || "this option"} from ${place}?`;

  return (
    <div className="form option-review">
      <p>{question}</p>
      <ul>
        {remaining.map((option, index) => {
          const name =
            option.title.trim() || "Option " + (options.indexOf(option) + 1);
          const booking = optionBooking(item, option.id);
          const removing = !choosing || removeIds.includes(option.id);
          return (
            <li key={option.id}>
              <strong>{name}</strong>
              {booking && (
                <p className="option-booking">
                  Booked{booking.reference && ` · ${booking.reference}`}
                  {removing &&
                    ". Removing this option will remove its booking from the slot."}
                </p>
              )}
              {choosing && (
                <select
                  aria-label={`Backup decision for ${name}`}
                  data-autofocus={index === 0 ? "" : undefined}
                  value={removing ? "remove" : "keep"}
                  onChange={(event) => {
                    if (event.target.value === "remove") {
                      setRemoveIds((ids) => [...ids, option.id]);
                    } else {
                      setRemoveIds((ids) =>
                        ids.filter((id) => id !== option.id),
                      );
                    }
                  }}
                >
                  <option value="keep">Keep as backup</option>
                  <option value="remove">Remove from this slot</option>
                </select>
              )}
            </li>
          );
        })}
      </ul>
      <footer>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => onConfirm(choosing ? removeIds : [decision.optionId])}
        >
          {choosing ? "Confirm choice" : "Remove from this slot"}
        </button>
      </footer>
    </div>
  );
}
