"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { isPlacedActivity, transportFor, dayOf } from "@/lib/model";
import Agenda from "../agenda/Agenda";
import { AgendaControls } from "../agenda/controls/AgendaControls";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import { startDraftDrag } from "../agenda/agendaDrag";
import { SeparatePlansIcon, TrainPlus } from "../ui/marks/toolIcons";
import { Part } from "../ui/windows/Part";
import { ListMenu } from "./ListMenu";
import { PlanningSidebar } from "./PlanningSidebar";
import { ProfileSwitch } from "./header/ProfileSwitch";
import { useRemoving } from "./removals/useRemoving";
import { openDay } from "./panels/useVisitPanels";
import type { Planner } from "./usePlanner";

export function AgendaView({
  view,
  page,
  agenda,
  group,
  panels,
  openers,
  saving,
  changes,
  library,
  interest,
}: Pick<
  Planner,
  "view" | "page" | "agenda" | "group" | "panels" | "openers" | "saving" | "changes" | "library" | "interest"
>) {
  const { colors, identity, items, travelerId, trip } = view;
  const { compact, jump, overview, reveal, review, tab, workingDay, workspace } = page;
  const { panel, placed, sideOpen } = panels;
  const { addOptions, addStay, edit, addTransport, openTransport, planSeparately, show } = openers;
  const { busy, ownEdit } = saving;
  const { addQuick, keepQuick, move, resize, resizePlans, movePlans } = changes;
  const { edits } = library;
  const { remove, question } = useRemoving({ view, saving, changes, library });
  return (
    <div className="itinerary" hidden={tab !== "agenda"}>
      {compact ? (
        <SelectionBar selection={group} disabled={busy || !!edits.drafts.length} />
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
            )}
            {tab === "agenda" && (
              <div className="toolbar-middle">
                {group.active ? (
                  <SelectionBar selection={group} disabled={busy || !!edits.drafts.length} />
                ) : (
                  <ProfileSwitch view={view} page={page} agenda={agenda} />
                )}
              </div>
            )}
            <div className="tools view-tools">
              {overview && <span className="overview-label">Read only</span>}
              <AgendaControls
                shown={tab === "agenda"}
                settings={agenda}
                colors={colors}
                onReview={() => review(!agenda.review)}
              />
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
              <Part key={trip.id + workspace.section} name="This list">
                <ListMenu {...{ view, page, group, openers, saving, changes, library }}>
                  <PlanningSidebar
                    view={view}
                    page={page}
                    panels={panels}
                    openers={openers}
                    saving={saving}
                    changes={changes}
                    library={library}
                    interest={interest}
                  />
                </ListMenu>
              </Part>
            )}
          </aside>
        )}
        <div className="calendar-wrap">
          <Part key={trip.id} name="The itinerary">
            <Agenda
              workspaceAgenda
              trip={trip}
              ownEdit={ownEdit}
              selection={agenda.review || (group.active && tab !== "agenda") ? undefined : group}
              readOnly={agenda.review}
              saving={busy}
              unsavedDetails={!!edits.drafts.length}
              settings={agenda}
              now={overview ? undefined : agenda.now}
              overview={overview}
              cards={agenda.cards}
              interest={interest.byActivity}
              onAnytime={() => agenda.change({ anytime: !agenda.anytime })}
              onStays={() => agenda.change({ closedStays: !agenda.closedStays })}
              onEarlier={() => agenda.change({ openEarlier: !agenda.openEarlier })}
              onTransport={(day, time, from, to) => addTransport(day, time, { from, to })}
              colors={colors}
              travelerId={overview ? undefined : travelerId}
              selfId={identity}
              onAddDraft={(kind, day, time, transportId) => {
                if (kind === "separatePlans")
                  show({ kind: "separatePlans", slot: { day, time }, base: trip });
                else if (transportId) {
                  const transport = transportFor(trip, travelerId).find(
                    (j) => j.id === transportId && j.legs.some((l) => l.pending),
                  );
                  const legId = transport?.legs.find((leg) => leg.pending)?.id;
                  if (transport) openTransport(transport, legId, time ? { day, time } : undefined);
                } else addTransport(day, time);
              }}
              onEditSeparatePlans={(separatePlansId) =>
                show({ kind: "separatePlans", separatePlansId, mode: "edit", base: trip })
              }
              onResizeSeparatePlans={resizePlans}
              onMoveSeparatePlans={movePlans}
              focusDay={workingDay}
              editingDay={
                tab === "agenda"
                  ? (openDay(panel, placed && dayOf(placed)) ?? panels.active?.initial.date ?? undefined)
                  : undefined
              }
              panelOpen={sideOpen}
              reveal={tab === "agenda" ? reveal : undefined}
              onVisibleDay={(day) => {
                if (tab === "agenda" && day !== workingDay && agenda.dates.some((shown) => shown.day === day))
                  workspace.focus(day);
              }}
              onEdit={edit}
              onCloseWay={(way) => agenda.change({ closedWays: [...(agenda.closedWays ?? []), way] })}
              onAddStay={addStay}
              onQuick={addQuick}
              onMove={move}
              onResize={(id, end) => void resize(id, { end })}
              onResizeStart={(id, start) => void resize(id, { start })}
              onPlanSeparately={(id) => planSeparately(id)}
              onAddOptions={addOptions}
              onKeepQuick={(id) => {
                const item = items.find((row) => row.id === id);
                if (item && isPlacedActivity(item)) void keepQuick(item);
              }}
              onRemove={remove}
              onOpenDay={(day) => {
                agenda.change({ phoneView: "One day" });
                jump(day);
              }}
            />
          </Part>
        </div>
      </div>
      {question}
    </div>
  );
}
