"use client";

import { ChevronDown, Columns3, List, Map, Square } from "lucide-react";
import { type PhoneView, phoneViews } from "../agenda/controls/AgendaSettings";
import { ProfileSwitch } from "../planner/header/ProfileSwitch";
import type { RecoveryState } from "../planner/saving/Recovery";
import { ResumeDraft } from "../planner/drafts/ResumeDraft";
import { SaveState } from "../planner/saving/SaveState";
import type { Planner } from "../planner/usePlanner";
import { TripArtwork } from "../trips/TripArtwork";
import { MenuChoice } from "../ui/lists/MenuChoice";
import { ViewMenu } from "../ui/lists/ViewMenu";
import { DateStrip } from "./DateStrip";
import { PhoneMenu } from "./PhoneMenu";

const viewIcons = { "Whole trip": List, "One day": Square, "Three days": Columns3 } satisfies Record<
  PhoneView,
  unknown
>;

export function PhoneHeader({
  app,
  view,
  page,
  agenda,
  group,
  openers,
  dialogs,
  saving,
  drafts,
  status,
  recovery,
}: Pick<
  Planner,
  "app" | "view" | "page" | "agenda" | "group" | "openers" | "dialogs" | "saving" | "drafts" | "status"
> & {
  recovery: RecoveryState;
}) {
  const { appearance } = app;
  const { trip } = view;
  const { map, tab } = page;
  const { show } = openers;
  const ViewIcon = viewIcons[agenda.phoneView];
  return (
    <header className="phone-header">
      {appearance.design === "daybreak" && appearance.illustration && (
        <TripArtwork design={appearance.design} destination={trip.destination} />
      )}
      <div className="phone-bar">
        <div className="trip-identity">
          <h1 aria-label={trip.title}>
            <button
              aria-label={`${trip.title} · My trips`}
              aria-haspopup="dialog"
              onClick={() => show({ kind: "trips" })}
            >
              <span>{trip.title}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </h1>
        </div>
        <SaveState status={status.page} />
        <ResumeDraft page={page} drafts={drafts} />
        {tab === "agenda" && (
          <>
            <ProfileSwitch view={view} page={page} agenda={agenda} />
            {map.available && (
              <button
                type="button"
                className="tool"
                aria-label="Map"
                aria-pressed={map.open}
                onClick={map.toggle}
              >
                <Map size={18} aria-hidden="true" />
              </button>
            )}
            <ViewMenu
              label="View"
              choice={agenda.phoneView}
              icon={<ViewIcon size={18} />}
              className="tool"
              menuClass="phone-menu"
            >
              <div className="pill-choices">
                {phoneViews.map((view) => {
                  const Icon = viewIcons[view];
                  return (
                    <MenuChoice
                      key={view}
                      mark={<Icon size={16} aria-hidden="true" />}
                      chosen={view === agenda.phoneView}
                      choose={() => agenda.change({ phoneView: view })}
                    >
                      {view}
                    </MenuChoice>
                  );
                })}
              </div>
            </ViewMenu>
          </>
        )}
        <PhoneMenu
          view={view}
          page={page}
          agenda={agenda}
          group={group}
          openers={openers}
          dialogs={dialogs}
          saving={saving}
          recovery={recovery}
        />
      </div>
      {tab === "agenda" && agenda.phoneView !== "Three days" && <DateStrip page={page} agenda={agenda} />}
    </header>
  );
}
