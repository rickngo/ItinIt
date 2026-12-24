"use client";

import type { VisitItem } from "@/lib/model";
import { useVisitForm, type VisitFormProps } from "./useVisitForm";
import { VisitWindow } from "./VisitWindow";

type Props = VisitFormProps & { close: () => void };

/** Which parent activity of that day it belongs to. */
export function ParentWindow({ parents, close, ...props }: Props & { parents: VisitItem[] }) {
  const form = useVisitForm(props);
  const { change, item } = form;
  return (
    <VisitWindow form={form} label="Part of" close={close}>
      <label>
        Part of
        <select
          value={item.parentId ?? ""}
          onChange={(event) => change("parentId", event.target.value || undefined)}
        >
          <option value="">None</option>
          {parents
            .filter((entry) => entry.date === item.date || entry.id === item.parentId)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.title}
              </option>
            ))}
        </select>
      </label>
    </VisitWindow>
  );
}

/** Who a visit is for, while the group has separate plans. */
export function AttendingWindow({ customize, close, ...props }: Props & { customize: () => void }) {
  const form = useVisitForm(props);
  const { change, initial, item, outside } = form;
  return (
    <VisitWindow form={form} label="Attending" close={close}>
      {outside && !item.holds && (
        <small>Crosses the split. Customize attendance for the entire visit or adjust the split.</small>
      )}
      {initial.unusualAttendance && <small>Edits update this visit for all attendees.</small>}
      {initial.pathId && (
        <label className="check">
          <input
            type="checkbox"
            checked={item.pathId === null}
            onChange={(event) => change("pathId", event.target.checked ? null : initial.pathId)}
          />
          Share with everyone
        </label>
      )}
      <button
        type="button"
        className="activity-link"
        disabled={item.holds}
        onClick={() => {
          close();
          customize();
        }}
      >
        Customize
      </button>
    </VisitWindow>
  );
}
