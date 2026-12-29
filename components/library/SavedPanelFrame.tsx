"use client";

import { type ReactNode, type RefObject, useState } from "react";
import { CalendarPlus } from "lucide-react";
import type { AgendaItem, SavedActivity, Trip } from "@/lib/model";
import type { Palette } from "../ui/marks/CategoryColors";
import { RemoveLine } from "../ui/windows/DetailLine";
import { RemoveDialog } from "../ui/windows/RemoveDialog";
import type { ActivityActions } from "./activityActions";
import type { AreaPart } from "./areaPrompt";
import type { ActivityDetails } from "./activityDetails";
import { EditProblem } from "./ActivityFields";
import { NameHeading } from "./NameHeading";
import { PanelHeader } from "./PanelHeader";

export type SavedPanelProps = {
  actions: ActivityActions;
  trip: Trip;
  activity: SavedActivity;
  entries: AgendaItem[];
  busy: boolean;
  colors: Palette;
  focusVisits: boolean;
  focusField?: "name" | "error" | AreaPart;
  close: () => void;
  remove: () => Promise<void>;
  edit: (entry: AgendaItem) => void;
  view: (entry: AgendaItem) => void;
  interest: ReactNode;
  status: ReactNode;
};

/** The field whose value couldn't be saved, when the panel opened because of it. */
export const invalidField = ({ actions, activity, focusField }: SavedPanelProps) =>
  focusField === "error" ? actions.edits.draft(activity.id)?.invalid : undefined;

export function SavedPanelFrame({
  panel,
  details,
  inUse,
  body,
  children,
}: {
  panel: SavedPanelProps;
  details: ActivityDetails;
  inUse?: string;
  body: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const [deleting, setDeleting] = useState(false);
  const { actions, activity, busy, close, colors, focusField, remove, status } = panel;
  const { edits } = actions;
  const naming = focusField === "name" || invalidField(panel) === "title";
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
