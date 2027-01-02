"use client";

import { Map, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AgendaControls } from "../agenda/controls/AgendaControls";
import { startDraftDrag } from "../agenda/agendaDrag";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import { SeparatePlansIcon, TrainPlus } from "../ui/marks/toolIcons";
import { ProfileSwitch } from "./header/ProfileSwitch";
import type { Planner } from "./usePlanner";

type Props = Pick<Planner, "view" | "page" | "agenda" | "group" | "openers" | "saving" | "library">;

function PlanTools({ view, page, agenda, group, openers, saving: { busy } }: Props) {
  const { workspace } = page;
  const { addTransport, show } = openers;
  const { trip } = view;
  return (
    <div className="tools">
      <button
        className="tool"
        aria-label={workspace.open ? "Collapse sidebar" : "Show sidebar"}
        data-hint={workspace.open ? "Collapse sidebar" : "Show sidebar"}
        aria-expanded={workspace.open}
        aria-controls="planning-sidebar"
        onClick={() => {
          group.cancel();
          workspace.toggle();
        }}
      >
        {workspace.open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
      </button>
      <SelectButton selection={group} disabled={busy} />
      <button
        type="button"
        className="tool"
        aria-label="Add transport"
        data-hint="Add transport"
        disabled={busy || group.active}
        draggable={!busy && !group.active && !agenda.list}
        onDragStart={(event) => startDraftDrag(event, "transport")}
        onClick={() => addTransport()}
      >
        <TrainPlus size={16} />
      </button>
      <button
        type="button"
        className="tool"
        aria-label="Plan separately"
        data-hint="Plan separately"
        disabled={busy || group.active}
        draggable={!busy && !group.active && !agenda.list}
        onDragStart={(event) => startDraftDrag(event, "separatePlans")}
        onClick={() => show({ kind: "separatePlans", base: trip })}
      >
        <SeparatePlansIcon size={16} />
      </button>
    </div>
  );
}

export function AgendaTools(props: Props) {
  const { view, page, agenda, group, saving, library } = props;
  const { map, overview, review, tab } = page;
  return (
    <div className="agenda-tools">
      <div className="board-heading">
        {!agenda.review && <PlanTools {...props} />}
        {tab === "agenda" && (
          <div className="toolbar-middle">
            {group.active ? (
              <SelectionBar selection={group} disabled={saving.busy || !!library.edits.drafts.length} />
            ) : (
              <ProfileSwitch view={view} page={page} agenda={agenda} />
            )}
          </div>
        )}
        <div className="tools view-tools">
          {overview && <span className="overview-label">Read only</span>}
          {map.available && (
            <button
              type="button"
              className="tool"
              aria-label="Map"
              data-hint="Map"
              aria-pressed={map.open}
              onClick={map.toggle}
            >
              <Map size={16} aria-hidden="true" />
            </button>
          )}
          <AgendaControls
            shown={tab === "agenda"}
            settings={agenda}
            colors={view.colors}
            onReview={() => review(!agenda.review)}
          />
        </div>
      </div>
    </div>
  );
}
