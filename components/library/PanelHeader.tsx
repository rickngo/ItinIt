import type { ReactNode } from "react";
import { X } from "lucide-react";
import { PausedDraftsRow } from "../planner/PausedDrafts";
import { DeleteDialogAction } from "../ui/Dialog";
import { Directions } from "../ui/Directions";
import { usePhone } from "../ui/useMedia";

/** The top of every side panel, with its close button at the end. */
export function PanelHeader({
  title,
  close,
  remove,
  removeLabel = "Remove from itinerary",
  dirty,
  disabled,
  place,
}: {
  /** The words, or the name of an activity with its icon. */
  title: ReactNode;
  close: () => void;
  remove?: () => void;
  removeLabel?: string;
  dirty?: boolean;
  disabled: boolean;
  /** Where the stay is. A phone offers the way there. */
  place?: { name: string; address?: string };
}) {
  const phone = usePhone();
  return (
    <>
      <header className="panel-heading">
        {typeof title === "string" ? <h2>{title}</h2> : title}
        {phone && place && <Directions icon className="icon" name={place.name} address={place.address} />}
        {remove && <DeleteDialogAction label={removeLabel} disabled={disabled} onClick={remove} />}
        <button
          type="button"
          className="icon"
          aria-label="Close panel"
          data-hint={dirty ? "Close and keep draft" : "Close"}
          disabled={disabled}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <PausedDraftsRow />
    </>
  );
}
