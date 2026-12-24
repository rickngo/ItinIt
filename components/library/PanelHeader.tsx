import type { ReactNode } from "react";
import { X } from "lucide-react";
import { PausedDraftsRow } from "../planner/PausedDrafts";

/** The top of every side panel, with its close button at the end. */
export function PanelHeader({
  title,
  close,
  dirty,
  disabled,
}: {
  /** The words, or the name of an activity with its icon. */
  title: ReactNode;
  close: () => void;
  dirty?: boolean;
  disabled: boolean;
}) {
  return (
    <>
      <header className="panel-heading">
        {typeof title === "string" ? <h2>{title}</h2> : title}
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
