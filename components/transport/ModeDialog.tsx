import { useState } from "react";
import { newRow, type SavedMode, type Trip, usualModes } from "@/lib/model";
import { Dialog } from "../ui/windows/Dialog";
import { subcategories } from "../ui/marks/itemIcons";
import { useTask } from "../ui/hooks/useTask";

export default function ModeDialog({
  mode,
  trip,
  close,
  save,
}: {
  mode?: SavedMode;
  trip: Trip;
  close: () => void;
  save: (mode: SavedMode, remove: boolean) => Promise<void>;
}) {
  const [value, set] = useState<SavedMode>(() => mode ?? { ...newRow(trip), name: "" });
  const { busy, error, run } = useTask();
  const [remove, confirm] = useState(false);
  const submit = () =>
    run(async () => {
      const name = value.name.trim().toLowerCase();
      if (!remove && usualModes.some((usual) => usual.name.toLowerCase() === name))
        throw Error("This mode is already available.");
      await save(value, remove);
      close();
    });
  return (
    <Dialog title={mode ? "Edit transport mode" : "New transport mode"} onClose={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Name
          <input
            data-autofocus
            required
            value={value.name}
            onChange={(e) => set({ ...value, name: e.target.value })}
          />
        </label>
        {!mode && (
          <label>
            Mode type
            <select
              value={value.type ?? ""}
              onChange={(e) => set({ ...value, type: e.target.value || undefined })}
            >
              <option value="">Other</option>
              {subcategories.transport.map((type) => (
                <option key={type} value={type}>
                  {type === "Walking" ? "Walk" : type}
                </option>
              ))}
            </select>
          </label>
        )}
        <details>
          <summary>Optional details</summary>
          <div className="extra">
            <label>
              Mode notes
              <textarea
                value={value.notes ?? ""}
                onChange={(e) => set({ ...value, notes: e.target.value })}
              />
            </label>
            <label>
              Website
              <input
                type="url"
                value={value.website ?? ""}
                onChange={(e) => set({ ...value, website: e.target.value })}
              />
            </label>
          </div>
        </details>
        {mode && <small>Changes apply everywhere this mode is used.</small>}
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <footer>
          {mode && !remove && (
            <button type="button" className="activity-link footer-leading" onClick={() => confirm(true)}>
              Delete mode
            </button>
          )}
          <button className="outline-new" type="button" onClick={close}>
            Cancel
          </button>
          <button className={remove ? "danger confirm-delete" : "primary"} disabled={busy}>
            {remove ? "Delete" : "Save transport mode"}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
