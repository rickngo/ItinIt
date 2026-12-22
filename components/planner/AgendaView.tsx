"use client";

import { useRef } from "react";
import { Clock3, PanelLeftClose, PanelLeftOpen, Route, TrainFront } from "lucide-react";
import { journeysFor, tripDays } from "@/lib/model";
import Agenda from "../agenda/Agenda";
import { AgendaControls } from "../agenda/AgendaSettings";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import { startDraftDrag } from "../agenda/agendaDrag";
import { PlannerLibrary } from "./PlannerLibrary";
import { ProfileSwitch } from "./ProfileSwitch";
import type { Planner } from "./usePlanner";

/** The calendar with its toolbar and the sidebar of things to add. */
export function AgendaView({ planner }: { planner: Planner }) {
  const {
    add,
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
    move,
    openJourney,
    overview,
    panel,
    panels,
    resize,
    resizePlans,
    reveal,
    review,
    selected,
    setReveal,
    show,
    tab,
    travelerId,
    trip,
    workingDay,
    workspace,
  } = planner;
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const profileSwitch = <ProfileSwitch planner={planner} />;
  const days = tripDays(trip);
  return (
    <div className="itinerary" hidden={tab !== "agenda"}>
      <div className="agenda-tools">
        <div className="board-heading">
          <div className="agenda-nav">
            {!agenda.review && (
              <button
                className="icon"
                ref={sidebarToggle}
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
            )}
            {agenda.now && !overview && (
              <button
                className="outline-new ag-today"
                aria-label="Now"
                data-hint="Now"
                onClick={() => {
                  const day = agenda.now!.day;
                  workspace.closeDrawer();
                  workspace.focus(day);
                  setReveal({ day, now: true });
                }}
              >
                <Clock3 size={16} />
              </button>
            )}
          </div>
          {tab === "agenda" && (
            <SelectionBar selection={group} disabled={disabled || !!edits.drafts.length} />
          )}
          <div className="board-actions">
            {overview && <span className="overview-label">Read only</span>}
            {tab === "agenda" && profileSwitch}
            {!agenda.review && <SelectButton selection={group} disabled={disabled} />}
            {!agenda.review && (
              <>
                <button
                  type="button"
                  className="outline-new ag-extra"
                  aria-label="Add transport"
                  data-hint="Add transport"
                  disabled={disabled || group.active}
                  draggable={!disabled && !group.active && !agenda.list}
                  onDragStart={(event) => startDraftDrag(event, "transport")}
                  onClick={() => openJourney()}
                >
                  <TrainFront size={16} aria-hidden="true" /> <span>Add transport</span>
                </button>
                <button
                  type="button"
                  className="outline-new ag-extra"
                  aria-label="Plan separately"
                  data-hint="Plan separately"
                  disabled={disabled || group.active}
                  draggable={!disabled && !group.active && !agenda.list}
                  onDragStart={(event) => startDraftDrag(event, "split")}
                  onClick={() => show({ kind: "split", base: trip })}
                >
                  <Route size={16} aria-hidden="true" /> <span>Plan separately</span>
                </button>
              </>
            )}
            <AgendaControls settings={agenda} onReview={() => review(!agenda.review)} />
          </div>
        </div>
      </div>
      <div className="board-layout">
        <aside
          inert={group.active && tab === "agenda"}
          id="planning-sidebar"
          aria-label="Planning sidebar"
          hidden={!workspace.open || agenda.review}
          onKeyDown={(event) => {
            if (
              compact &&
              event.key === "Escape" &&
              !event.defaultPrevented &&
              !event.currentTarget.querySelector(":popover-open")
            ) {
              workspace.toggle();
              sidebarToggle.current?.focus();
            }
          }}
        >
          {compact && (
            <div className="seg" role="group" aria-label="Sidebar collection">
              {(
                [
                  ["activity", "Activities"],
                  ["hotel", "Stays"],
                  ["transport", "Transport"],
                ] as const
              ).map(([section, label]) => (
                <button
                  key={section}
                  aria-label={label + " in sidebar"}
                  aria-pressed={workspace.section === section}
                  onClick={() => workspace.select(section)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === "agenda" && workspace.open && (
            <PlannerLibrary
              planner={planner}
              section={workspace.section === "all" ? "activity" : workspace.section}
            />
          )}
        </aside>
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
            onTransport={(day, time, from, to) => openJourney(undefined, day, time, { from, to })}
            colors={colors}
            travelerId={overview ? undefined : travelerId}
            selfId={identity}
            onAddDraft={(kind, day, time, journeyId) => {
              if (kind === "split") show({ kind: "split", slot: { day, time }, base: trip });
              else if (journeyId) {
                const journey = journeysFor(trip, travelerId).find(
                  (j) => j.id === journeyId && j.legs.some((l) => l.pending),
                );
                if (journey) openJourney(journey, day, time);
              } else openJourney(undefined, day, time);
            }}
            onEditSplit={(splitId) => show({ kind: "split", splitId, mode: "preview", base: trip })}
            onResizeSplit={resizePlans}
            focusDay={workspace.loaded ? workingDay : undefined}
            editingDay={tab === "agenda" ? (panels.active?.initial.date ?? undefined) : undefined}
            panelOpen={
              !!panels.active || panel?.kind === "general" || (panel?.kind === "details" && !!selected)
            }
            reveal={tab === "agenda" ? reveal : undefined}
            onVisibleDay={(day) => {
              if (tab === "agenda" && day !== workingDay && days.includes(day)) workspace.focus(day);
            }}
            onEdit={edit}
            onAdd={add}
            onMove={move}
            onResize={resize}
          />
        </div>
      </div>
    </div>
  );
}
