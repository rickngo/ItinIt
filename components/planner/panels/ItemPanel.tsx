import type { ReactNode } from "react";
import { PanelHeader } from "../../library/PanelHeader";
import { MarksSaved, PanelStatus } from "../saving/SaveState";
import type { Planner } from "../usePlanner";

export function ItemPanel({
  panels,
  saving,
  status,
  id,
  label,
  title,
  problem,
  beside,
  children,
}: Pick<Planner, "panels" | "saving" | "status"> & {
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
      className="sheet activity-panel visit-panel"
    >
      <PanelHeader title={title} close={panels.close} disabled={saving.busy} />
      <div className="form">
        <div className="panel-inputs">
          <MarksSaved status={status.panel}>{children}</MarksSaved>
        </div>
        <footer>
          {problem}
          <PanelStatus status={status.panel} />
        </footer>
      </div>
      {beside}
    </section>
  );
}
