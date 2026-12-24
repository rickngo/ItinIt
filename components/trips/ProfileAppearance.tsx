import { useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { type AccountSettings, type Design, designs } from "@/lib/accountSettings";
import { saveAccountSettings } from "@/lib/cloud";
import type { useAppearance } from "../planner/Appearance";
import { hasArtwork } from "./TripArtwork";

type Look = Pick<AccountSettings, "design" | "dark" | "illustration">;

/** The look of the app. Each choice shows at once, and follows the person to other devices. */
export function ProfileAppearance({
  appearance,
  saved,
}: {
  appearance: ReturnType<typeof useAppearance>;
  saved: (settings: AccountSettings) => void;
}) {
  const { design, dark, illustration, unsaved, change } = appearance;
  const [failed, setFailed] = useState(false);
  // One at a time, so that the last choice is also the last to arrive.
  const last = useRef(Promise.resolve());
  function choose(update: Look = {}) {
    if (Object.keys(update).length) change(update);
    const look = { design, dark, illustration, ...update };
    last.current = last.current.then(() =>
      saveAccountSettings(look).then(
        (settings) => {
          setFailed(false);
          saved(settings);
        },
        () => setFailed(true),
      ),
    );
  }
  return (
    <div className="settings-group" role="group" aria-labelledby="appearance-heading">
      <h3 id="appearance-heading">Appearance</h3>
      <label className="settings-row">
        <span>Theme</span>
        <select
          aria-label="Theme"
          value={design}
          onChange={(event) => choose({ design: event.target.value as Design })}
        >
          {(Object.keys(designs) as Design[]).map((id) => (
            <option key={id} value={id}>
              {designs[id]}
            </option>
          ))}
        </select>
      </label>
      <div className="settings-row">
        <span>Color mode</span>
        <div className="toggle" role="group" aria-label="Color mode">
          <button type="button" aria-pressed={!dark} onClick={() => choose({ dark: false })}>
            <Sun size={14} aria-hidden="true" /> Light
          </button>
          <button type="button" aria-pressed={dark} onClick={() => choose({ dark: true })}>
            <Moon size={14} aria-hidden="true" /> Dark
          </button>
        </div>
      </div>
      {hasArtwork(design) && (
        <label className="settings-row">
          <span>Trip illustration</span>
          <input
            type="checkbox"
            checked={illustration}
            onChange={(event) => choose({ illustration: event.target.checked })}
          />
        </label>
      )}
      {failed && (
        <div role="alert" className="error">
          {unsaved ? "This only applies until you reload. " : "This is saved on this device only. "}
          <button type="button" className="activity-link" onClick={() => choose()}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
