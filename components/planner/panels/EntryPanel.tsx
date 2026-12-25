import type { ReactNode } from "react";
import { PanelHeader } from "../../library/PanelHeader";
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
      <PanelHeader title={title} close={() => closePanel(planner)} disabled={planner.disabled} />
      <div className="form">
        <div className="panel-inputs">{children}</div>
        {problem}
      </div>
      {beside}
    </section>
  );
}
