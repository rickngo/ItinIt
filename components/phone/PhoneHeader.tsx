"use client";

import { ChevronDown, Columns3, List, Square } from "lucide-react";
import { type PhoneView, phoneViews } from "../agenda/AgendaSettings";
import { ProfileSwitch } from "../planner/ProfileSwitch";
import type { RecoveryState } from "../planner/Recovery";
import { ResumeDraft } from "../planner/ResumeDraft";
import { SaveState } from "../planner/SaveState";
import type { Planner } from "../planner/usePlanner";
import { TripArtwork } from "../trips/TripArtwork";
import { MenuChoice } from "../ui/MenuChoice";
import { ViewMenu } from "../ui/ViewMenu";
import { DateStrip } from "./DateStrip";
import { PhoneMenu } from "./PhoneMenu";
import "./phone.css";
import "./landscape.css";

const viewIcons = { "Whole trip": List, "One day": Square, "Three days": Columns3 } satisfies Record<
  PhoneView,
  unknown
>;

/** The trip, whose plan it shows, how to look at it, and a menu for everything else, in one row. */
export function PhoneHeader({ planner, recovery }: { planner: Planner; recovery: RecoveryState }) {
  const { agenda, appearance, show, tab, trip } = planner;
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
        <SaveState planner={planner} />
        <ResumeDraft planner={planner} />
        {tab === "agenda" && (
          <>
            <ProfileSwitch planner={planner} />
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
        <PhoneMenu planner={planner} recovery={recovery} />
      </div>
      {tab === "agenda" && agenda.phoneView !== "Three days" && <DateStrip planner={planner} />}
    </header>
  );
}
