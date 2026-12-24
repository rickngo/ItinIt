"use client";

import { type SubmitEvent, useState } from "react";
import { type ItemDraft, newRow, type Trip } from "@/lib/model";
import { ActivityField, type FieldSource, HotelFieldSet } from "../library/ActivityFields";
import { itemValues, problemWith, valuesToItem } from "../library/useActivityEdits";
import { Dialog } from "../ui/Dialog";
import { blankItem } from "../ui/items";
import { message } from "../ui/message";

/** Saves a hotel without any nights yet. */
export function HotelForm({
  trip,
  busy,
  close,
  save,
}: {
  trip: Trip;
  busy: boolean;
  close: () => void;
  save: (item: ItemDraft) => Promise<void>;
}) {
  const [item] = useState(() => blankItem(null, null, "hotel"));
  const [values, setValues] = useState(() => itemValues(item));
  const [problem, setProblem] = useState<ReturnType<typeof problemWith>>();
  const [error, setError] = useState("");
  const source: FieldSource = {
    values: () => values,
    change: (_, field, value) => setValues((now) => ({ ...now, [field]: value })),
    draft: () => ({ invalid: problem?.field }),
  };
  const fields = {
    trip,
    edits: source,
    activity: { ...newRow(trip, item.id), name: "", regionId: null, kind: "hotel" as const },
  };
  const cancel = () => {
    if (!busy) close();
  };
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const wrong = problemWith("hotel", values);
    setProblem(wrong);
    setError(wrong?.message ?? "");
    if (wrong) return form.querySelector<HTMLElement>(`[data-field="${wrong.field}"]`)?.focus();
    try {
      await save({ ...item, ...valuesToItem(values) });
    } catch (e) {
      setError(message(e, "Couldn’t save this hotel. Try again."));
    }
  }
  return (
    <Dialog title="Save a hotel" onClose={cancel}>
      <form className="form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
        <ActivityField {...fields} field="title" />
        <HotelFieldSet {...fields} />
        <footer>
          {error && (
            <p id={"field-error-" + item.id} className="error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="outline-new" disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save hotel"}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
