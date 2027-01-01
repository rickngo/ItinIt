"use client";

import { SelectionBar } from "../selection/SelectionBar";
import { Part } from "../ui/windows/Part";
import { AgendaTools } from "./AgendaTools";
import { Itinerary } from "./Itinerary";
import { ListMenu } from "./ListMenu";
import { PlanningSidebar } from "./PlanningSidebar";
import { useRemoving } from "./removals/useRemoving";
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
  const { trip } = view;
  const { compact, tab, workspace } = page;
  const { remove, question } = useRemoving({ view, saving, changes, library });
  return (
    <div className="itinerary" hidden={tab !== "agenda"}>
      {compact ? (
        <SelectionBar selection={group} disabled={saving.busy || !!library.edits.drafts.length} />
      ) : (
        <AgendaTools {...{ view, page, agenda, group, openers, saving, library }} />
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
            <Itinerary
              {...{ view, page, agenda, group, panels, openers, saving, changes, library, interest, remove }}
            />
          </Part>
        </div>
      </div>
      {question}
    </div>
  );
}
