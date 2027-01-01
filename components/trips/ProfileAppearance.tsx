import { Moon, Sun } from "lucide-react";
import { designs } from "@/lib/accountSettings";
import type { useAppearance } from "../planner/layout/Appearance";
import { hasArtwork } from "./TripArtwork";
import { keysOf } from "@/lib/keysOf";
import { chosen } from "../ui/fields/chosen";

export function ProfileAppearance({
  appearance,
  disabled,
}: {
  appearance: ReturnType<typeof useAppearance>;
  disabled: boolean;
}) {
  const { design, dark, illustration, preview } = appearance;
  return (
    <div className="settings-group" role="group" aria-labelledby="appearance-heading">
      <h3 id="appearance-heading">Appearance</h3>
      <label className="settings-row">
        <span>Theme</span>
        <select
          aria-label="Theme"
          disabled={disabled}
          value={design}
          onChange={(event) => preview({ design: chosen(event, keysOf(designs)) })}
        >
          {keysOf(designs).map((id) => (
            <option key={id} value={id}>
              {designs[id]}
            </option>
          ))}
        </select>
      </label>
      <div className="settings-row">
        <span>Color mode</span>
        <div className="toggle" role="group" aria-label="Color mode">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={!dark}
            onClick={() => preview({ dark: false })}
          >
            <Sun size={14} aria-hidden="true" /> Light
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={dark}
            onClick={() => preview({ dark: true })}
          >
            <Moon size={14} aria-hidden="true" /> Dark
          </button>
        </div>
      </div>
      {hasArtwork(design) && (
        <label className="settings-row">
          <span>Trip illustration</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={illustration}
            onChange={(event) => preview({ illustration: event.target.checked })}
          />
        </label>
      )}
    </div>
  );
}
