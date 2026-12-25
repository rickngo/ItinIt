"use client";

import { type ReactNode, type RefObject, useState } from "react";
import { CalendarPlus } from "lucide-react";
import type { SavedActivity } from "@/lib/model";
import type { Palette } from "../ui/marks/CategoryColors";
import { RemoveLine } from "../ui/windows/DetailLine";
import { RemoveDialog } from "../ui/windows/RemoveDialog";
import type { ActivityActions } from "./activityActions";
import type { ActivityDetails } from "./activityDetails";
import { EditProblem } from "./ActivityFields";
import { NameHeading } from "./NameHeading";
import { PanelHeader } from "./PanelHeader";

export function SavedPanelFrame({
  actions,
  activity,
  details,
  colors,
  busy,
  naming,
  inUse,
  body,
  close,
  remove,
  status,
  children,
}: {
  actions: ActivityActions;
  activity: SavedActivity;
  details: ActivityDetails;
  colors: Palette;
  busy: boolean;
  naming: boolean;
  inUse?: string;
  body: RefObject<HTMLDivElement | null>;
  close: () => void;
  remove: () => Promise<void>;
  status: ReactNode;
  children: ReactNode;
}) {
  const [deleting, setDeleting] = useState(false);
  const { edits } = actions;
  return (
    <>
      <PanelHeader
        title={
          <NameHeading
            name={details.values.title.trim() || activity.name}
            kind={activity.kind}
            subcategory={activity.subcategory}
            colors={colors}
            disabled={busy}
            editing={naming}
            rename={(name) => details.change({ title: name })}
          />
        }
        close={close}
        disabled={busy}
      />
      <div className="form" ref={body}>
        <div className="panel-inputs">
          <div className="detail-lines">
            {children}
            <RemoveLine words="Delete from library" disabled={busy} remove={() => setDeleting(true)} />
          </div>
        </div>
        <footer>
          <EditProblem activity={activity} edits={edits} busy={busy} />
          {status}
          <button
            className="primary"
            disabled={busy || !!edits.draft(activity.id)?.error}
            onClick={() => actions.schedule(activity)}
          >
            <CalendarPlus size={16} /> Add to itinerary
          </button>
        </footer>
      </div>
      {deleting && (
        <RemoveDialog
          verb="Delete"
          name={activity.name}
          busy={busy}
          blocked={!!inUse}
          close={() => setDeleting(false)}
          remove={remove}
        >
          {inUse && <p>Remove its {inUse} first.</p>}
        </RemoveDialog>
      )}
    </>
  );
}
