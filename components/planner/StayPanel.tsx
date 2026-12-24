"use client";

import { useState } from "react";
import { dateRange } from "@/lib/accommodation";
import { libraryItem, newId, reusableActivities, type StayItem, stayOptions, type Trip } from "@/lib/model";
import { chooseHotel, saveStay } from "@/lib/planning";
import { savedDetails } from "../library/activityDetails";
import { EditProblem } from "../library/ActivityFields";
import { NameHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { StayComparison } from "../stays/StayComparison";
import { StayLines } from "../stays/StayLines";
import type { StayPlan, StayWindowName } from "../stays/stayPlan";
import { useOpenWindow } from "../ui/DetailLine";
import { RemoveDialog } from "../ui/RemoveDialog";
import type { Planner } from "./usePlanner";
import type { StayTarget } from "./useVisitPanels";

/** A stay on the itinerary. It always shows the plan as it is, and saves one line at a time. */
export function StayPanel({
  planner,
  target,
  entry,
}: {
  planner: Planner;
  target: StayTarget;
  entry: StayItem;
}) {
  const {
    changeStay,
    colors,
    comparison,
    disabled,
    edits,
    panelFocus,
    panels,
    removeVisit,
    report,
    tab,
    travelerId,
    trip,
  } = planner;
  const { id } = entry;
  const [hotel, openHotel] = useState(target.hotel);
  const [removing, setRemoving] = useState(false);
  const window = useOpenWindow<StayWindowName>(target.open, panels.settled);
  const stay = trip.stays.find((s) => s.id === id)!;
  const plan: StayPlan = { stay, added: [] };
  const options = stayOptions(stay);
  const several = options.length > 1;
  const shown = several && options.find((o) => o.activityId === hotel);
  const about = shown ? shown.activityId : stay.comparing ? undefined : stay.activityId;
  const activity = about ? edits.find(about) : undefined;
  const details = activity && savedDetails(trip, activity, edits);
  const detailsOf = (hotel: string) => savedDetails(trip, edits.find(hotel)!, edits);

  const save = (next: StayPlan, base: Trip) =>
    changeStay(saveStay(base, next.stay, next.added), base, id, {
      shown: window.close,
      reopen: () => panels.switchTo({ kind: "stay", id, hotel, open: window.name, unsaved: next, base }),
    });
  const act = (next: StayPlan) =>
    void save(next, trip).catch((e: unknown) => report("change " + entry.title, e));
  const close = () => {
    panels.switchTo();
    if (tab === "hotel") panelFocus.leaveStay();
  };
  /** Starts a visit for arriving or leaving, at the hour planned for it. */
  function schedule(hotel: string, kind: "check-in" | "check-out", time?: string) {
    const routine = reusableActivities(trip).find((a) => a.id === "reusable-activity-" + kind)!;
    panels.visit({
      kind: "item",
      fresh: true,
      base: trip,
      travelerId,
      initial: {
        ...libraryItem(trip, routine),
        id: newId(),
        date: kind === "check-in" ? stay.checkIn : stay.checkOut,
        time: time || (kind === "check-in" ? "15:00" : "11:00"),
        notes: detailsOf(hotel).values.title,
      },
    });
  }
  const name = details ? details.values.title.trim() || details.activity.name : "Choosing a hotel";
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={name}
      data-entry={id}
      className="activity-panel visit-panel"
    >
      <PanelHeader
        title={
          <NameHeading
            key={about}
            name={name}
            kind="hotel"
            subcategory={details?.activity.subcategory}
            colors={colors}
            disabled={disabled}
            // The name of a choice between hotels is the name of the one chosen, which has a page of its own.
            rename={details && (!several || shown) ? (title) => details.change({ title }) : undefined}
          />
        }
        close={close}
        disabled={disabled}
      />
      <div className="form">
        <div className="panel-inputs">
          <StayLines
            trip={trip}
            plan={plan}
            hotel={hotel}
            placed
            detailsOf={detailsOf}
            hotels={trip.activities.filter((a) => a.kind === "hotel")}
            window={window}
            unsaved={target.unsaved && target.base && { plan: target.unsaved, base: target.base }}
            disabled={disabled}
            save={save}
            act={act}
            openHotel={(next) => {
              window.close();
              openHotel(next);
            }}
            schedule={schedule}
            remove={() => setRemoving(true)}
          />
        </div>
        {activity && <EditProblem activity={activity} edits={edits} busy={disabled} />}
      </div>
      {several && comparison && (
        <StayComparison
          plan={plan}
          place={comparison}
          active={hotel}
          disabled={disabled}
          detailsOf={detailsOf}
          open={openHotel}
          choose={(id) => act({ ...plan, stay: chooseHotel(stay, id) })}
        />
      )}
      {removing && (
        <RemoveDialog
          name={stay.comparing ? "stay" : name}
          busy={disabled}
          close={() => setRemoving(false)}
          remove={async () => {
            // The panel leaves the screen while this saves, so its question goes first.
            setRemoving(false);
            await removeVisit(entry);
          }}
        >
          <p>{dateRange(stay)}</p>
          {stay.bookings.map((booking) => (
            <strong key={booking.activityId}>
              {[detailsOf(booking.activityId).values.title, booking.reference].filter(Boolean).join(" · ")} ·
              Your booking won’t be canceled.
            </strong>
          ))}
        </RemoveDialog>
      )}
    </section>
  );
}
