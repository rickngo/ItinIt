import { useState } from "react";
import { newRow, type SavedActivity, type Trip } from "@/lib/model";
import { Dialog } from "../ui/windows/Dialog";
import { subcategories, transportPresets } from "../ui/marks/itemIcons";
import { useTask } from "../ui/hooks/useTask";

export default function ModeDialog({
  mode,
  trip,
  close,
  save,
}: {
  mode?: SavedActivity;
  trip: Trip;
  close: () => void;
  save: (mode: SavedActivity, remove: boolean) => Promise<void>;
}) {
  const [value, set] = useState<SavedActivity>(
    () => mode ?? { ...newRow(trip), kind: "transport", name: "", regionId: null },
  );
  const { busy, error, run } = useTask();
  const [remove, confirm] = useState(false);
  const submit = () =>
    run(async () => {
      const name = value.name.trim().toLowerCase();
      if (!remove && transportPresets.some(([preset]) => preset.toLowerCase() === name))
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
              value={value.subcategory ?? ""}
              onChange={(e) => set({ ...value, subcategory: e.target.value || undefined })}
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
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className={remove ? "confirm-delete" : "primary"} disabled={busy}>
            {remove ? "Delete" : "Save transport mode"}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
