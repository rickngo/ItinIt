import type { CSSProperties } from "react";
import { ItemIcon } from "../ui/marks/ItemIcon";
import type { Arranged } from "./arrange";

const keepFromMap = (button: HTMLElement | null) => {
  if (button) google.maps.OverlayView.preventMapHitsFrom(button);
};

export function PinButton({
  arranged: { pin, at, label },
  chosen,
  open,
}: {
  arranged: Arranged;
  chosen: boolean;
  open: () => void;
}) {
  const place = {
    "--pin": pin.color,
    "--pin-x": at.x + "px",
    "--pin-y": at.y + "px",
    "--name-x": (label ? label.x - at.x : 18) + "px",
    "--name-y": (label ? label.y - at.y : -9) + "px",
    "--name-width": label && label.width + "px",
  } as CSSProperties;
  return (
    <button
      ref={keepFromMap}
      type="button"
      className="map-pin"
      data-kind={pin.kind}
      data-named={!!label}
      style={place}
      aria-label={`${pin.name}, ${pin.when}`}
      aria-pressed={chosen}
      onClick={open}
    >
      <span className="map-pin-mark">
        {pin.number ?? <ItemIcon kind={pin.look} subcategory={pin.subcategory} size={14} />}
      </span>
      <span className="map-pin-name" aria-hidden="true">
        {pin.name}
      </span>
    </button>
  );
}
