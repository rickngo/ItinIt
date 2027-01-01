"use client";

import type { VisitItem } from "@/lib/model";
import { useVisitForm, type VisitFormProps } from "./useVisitForm";
import { VisitWindow } from "./VisitWindow";

type Props = VisitFormProps & { close: () => void };

export function ParentWindow({ parents, close, ...props }: Props & { parents: VisitItem[] }) {
  const form = useVisitForm(props);
  const { change, item } = form;
  return (
    <VisitWindow form={form} label="Part of" close={close}>
      <label>
        Part of
        <select
          value={item.parentId ?? ""}
          onChange={(event) =>
            change("parentId", parents.find((parent) => parent.id === event.target.value)?.id)
          }
        >
          <option value="">None</option>
          {parents
            .filter((parent) => parent.date === item.date || parent.id === item.parentId)
            .map((parent) => (
              <option key={parent.id} value={parent.id}>
                {parent.title}
              </option>
            ))}
        </select>
      </label>
    </VisitWindow>
  );
}

export function AttendingWindow({ customize, close, ...props }: Props & { customize: () => void }) {
  const form = useVisitForm(props);
  const { change, initial, item, outside } = form;
  return (
    <VisitWindow form={form} label="Attending" close={close}>
      {outside && !item.holds && (
        <small>Crosses separate plans. Customize attendance for the entire visit or change their time.</small>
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
