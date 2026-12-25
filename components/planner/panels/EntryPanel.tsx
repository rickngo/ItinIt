import type { ReactNode } from "react";
import { PanelHeader } from "../../library/PanelHeader";
import { MarksSaved, PanelStatus } from "../saving/SaveState";
import { closePanel } from "./usePanelClose";
import type { Planner } from "../usePlanner";

export function EntryPanel({
  planner,
  id,
  label,
  title,
  problem,
  beside,
  children,
}: {
  planner: Planner;
  id: string;
  label: string;
  title: ReactNode;
  problem?: ReactNode;
  beside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={label}
      data-entry={id}
      className="activity-panel visit-panel"
    >
      <PanelHeader title={title} close={() => closePanel(planner)} disabled={planner.busy} />
      <div className="form">
        <div className="panel-inputs">
          <MarksSaved planner={planner}>{children}</MarksSaved>
        </div>
        <footer>
          {problem}
          <PanelStatus planner={planner} />
        </footer>
      </div>
      {beside}
    </section>
  );
}
