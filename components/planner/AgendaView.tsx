"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { journeysFor, tripDays } from "@/lib/model";
import Agenda from "../agenda/Agenda";
import { AgendaControls } from "../agenda/AgendaControls";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import { startDraftDrag } from "../agenda/agendaDrag";
import { SplitDown, TrainPlus } from "../ui/toolIcons";
import { PlannerLibrary } from "./PlannerLibrary";
import { ProfileSwitch } from "./ProfileSwitch";
import type { Planner } from "./usePlanner";

/** The calendar with its toolbar and the sidebar of things to add. */
export function AgendaView({ planner }: { planner: Planner }) {
  const {
    add,
    addQuick,
    agenda,
    busy,
    colors,
    compact,
    disabled,
    edit,
    edits,
    group,
    identity,
    interest,
    jump,
    move,
    addJourney,
    openJourney,
    overview,
    panels,
    placed,
    resize,
    resizePlans,
    reveal,
    review,
    show,
    sideOpen,
    tab,
    travelerId,
    trip,
    workingDay,
    workspace,
  } = planner;
  const days = tripDays(trip);
  return (
    <div className="itinerary" hidden={tab !== "agenda"}>
      {/* A phone keeps these in its header, apart from what to do with a selection. */}
      {compact ? (
        <SelectionBar selection={group} disabled={disabled || !!edits.drafts.length} />
      ) : (
        <div className="agenda-tools">
          <div className="board-heading">
            {!agenda.review && (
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
                <SelectButton selection={group} disabled={disabled} />
                <button
                  type="button"
                  className="tool"
                  aria-label="Add transport"
                  data-hint="Add transport"
                  disabled={disabled || group.active}
                  draggable={!disabled && !group.active && !agenda.list}
                  onDragStart={(event) => startDraftDrag(event, "transport")}
                  onClick={() => addJourney()}
                >
                  <TrainPlus size={16} />
                </button>
                <button
                  type="button"
                  className="tool"
                  aria-label="Plan separately"
                  data-hint="Plan separately"
                  disabled={disabled || group.active}
                  draggable={!disabled && !group.active && !agenda.list}
                  onDragStart={(event) => startDraftDrag(event, "split")}
                  onClick={() => show({ kind: "split", base: trip })}
                >
                  <SplitDown size={16} />
                </button>
              </div>
            )}
            {tab === "agenda" && (
              <div className="toolbar-middle">
                {group.active ? (
                  <SelectionBar selection={group} disabled={disabled || !!edits.drafts.length} />
                ) : (
                  <ProfileSwitch planner={planner} />
                )}
              </div>
            )}
            <div className="tools view-tools">
              {overview && <span className="overview-label">Read only</span>}
              <AgendaControls settings={agenda} colors={colors} onReview={() => review(!agenda.review)} />
            </div>
          </div>
        </div>
      )}
      <div className="board-layout">
        {!compact && (
          <aside
            inert={group.active && tab === "agenda"}
            id="planning-sidebar"
            aria-label="Planning sidebar"
            hidden={!workspace.open || agenda.review}
          >
            {tab === "agenda" && workspace.open && (
              <PlannerLibrary
                planner={planner}
                section={workspace.section === "all" ? "activity" : workspace.section}
              />
            )}
          </aside>
        )}
        <div className="calendar-wrap">
          <Agenda
            key={trip.id}
            workspaceAgenda
            trip={trip}
            selection={tab === "agenda" && !agenda.review ? group : undefined}
            readOnly={agenda.review}
            saving={busy}
            settings={agenda}
            now={overview ? undefined : agenda.now}
            overview={overview}
            cards={agenda.cards}
            interest={interest.byActivity}
            onAnytime={() => agenda.change({ anytime: !agenda.anytime })}
            onTransport={(day, time, from, to) => addJourney(day, time, { from, to })}
            colors={colors}
            travelerId={overview ? undefined : travelerId}
            selfId={identity}
            onAddDraft={(kind, day, time, journeyId) => {
              if (kind === "split") show({ kind: "split", slot: { day, time }, base: trip });
              else if (journeyId) {
                const journey = journeysFor(trip, travelerId).find(
                  (j) => j.id === journeyId && j.legs.some((l) => l.pending),
                );
                const part = journey?.legs.find((leg) => leg.pending)?.id;
                if (journey) openJourney(journey, part, time ? { day, time } : undefined);
              } else addJourney(day, time);
            }}
            onEditSplit={(splitId) => show({ kind: "split", splitId, mode: "preview", base: trip })}
            onResizeSplit={resizePlans}
            focusDay={workingDay}
            editingDay={
              tab === "agenda" ? (placed?.date ?? panels.active?.initial.date ?? undefined) : undefined
            }
            panelOpen={sideOpen}
            reveal={tab === "agenda" ? reveal : undefined}
            onVisibleDay={(day) => {
              if (tab === "agenda" && day !== workingDay && days.includes(day)) workspace.focus(day);
            }}
            onEdit={edit}
            onAdd={add}
            onQuick={addQuick}
            onMove={move}
            onResize={(id, end) => void resize(id, { end })}
            onResizeStart={(id, start) => void resize(id, { start })}
            onOpenDay={(day) => {
              agenda.change({ phoneView: "One day" });
              jump(day);
            }}
          />
        </div>
      </div>
    </div>
  );
}
