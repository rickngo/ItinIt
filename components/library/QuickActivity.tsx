"use client";

import { Check, X } from "lucide-react";
import { message } from "../ui/message";
import type { ActivityActions } from "./activityActions";

/** Adds an activity by name alone. */
export function QuickActivity({
  actions,
  disabled,
  added,
  cancel,
}: {
  actions: ActivityActions;
  disabled: boolean;
  added: (id: string) => void;
  cancel: () => void;
}) {
  const { name, error } = actions.entry!;
  return (
    <form
      className="quick-activity"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim() || disabled) return;
        try {
          await actions.create(name.trim(), added);
        } catch (failure) {
          actions.setEntry({
            name,
            error: message(failure, "Couldn’t save activity."),
          });
        }
      }}
    >
      <div className="search-input">
        <input
          autoFocus
          required
          aria-label="Activity name"
          placeholder="Activity name"
          value={name}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          disabled={disabled}
          onChange={(e) => actions.setEntry({ name: e.target.value })}
        />
        <button className="icon" aria-label={error ? "Retry" : "Add"} disabled={!name.trim() || disabled}>
          <Check size={16} aria-hidden="true" />
        </button>
        <button type="button" className="icon" aria-label="Cancel" disabled={disabled} onClick={cancel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {error && (
        <span role="alert" className="activity-problem">
          {error}
        </span>
      )}
    </form>
  );
}
