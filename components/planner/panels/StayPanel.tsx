"use client";

import { quickItem } from "../../visits/quickItems";
import { useState } from "react";
import { dateRange } from "@/lib/accommodation";
import { type StayItem, type Trip } from "@/lib/model";
import { chooseHotel, saveStay } from "@/lib/planning";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading } from "../../library/NameHeading";
import { StayComparison } from "../../stays/StayComparison";
import { StayLines } from "../../stays/StayLines";
import type { StayPlan, StayWindowName } from "../../stays/stayPlan";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import { ItemPanel } from "./ItemPanel";
import type { Planner } from "../usePlanner";
import type { StayTarget } from "./useVisitPanels";

export function StayPanel({
  view,
  panels,
  saves,
  changes,
  notices,
  library,
  status,
  target,
  item,
}: Pick<Planner, "view" | "panels" | "saves" | "changes" | "notices" | "library" | "status"> & {
  target: StayTarget;
  item: StayItem;
}) {
  const { colors, travelerId, trip } = view;
  const { comparison } = panels;
  const { busy } = saves;
  const { changeStay, removeVisit } = changes;
  const { report } = notices;
  const { edits } = library;
  const { id } = item;
  const [hotel, openHotel] = useState(target.hotel);
  const [removing, setRemoving] = useState(false);
  const window = useOpenWindow<StayWindowName>(target.open, panels.settled);
  const stay = trip.stays.find((s) => s.id === id)!;
  const plan: StayPlan = { stay, added: [] };
  const options = stay.options;
  const several = options.length > 1;
  const shown = several && options.find((o) => o.activityId === hotel);
  const about = shown ? shown.activityId : (stay.primaryActivityId ?? undefined);
  const activity = about ? edits.find(about) : undefined;
  const details = activity && savedDetails(trip, activity, edits);
  const detailsOf = (hotel: string) => savedDetails(trip, edits.find(hotel)!, edits);

  const save = (next: StayPlan, base: Trip) =>
    changeStay(saveStay(base, next.stay, next.added), base, id, {
      afterShown: window.close,
      reopen: () => panels.switchTo({ kind: "stay", id, hotel, open: window.name, unsaved: next, base }),
    });
  const act = (next: StayPlan) =>
    void save(next, trip).catch((e: unknown) => report("change " + item.title, e));
  function schedule(hotel: string, kind: "check-in" | "check-out", time?: string) {
    const arriving = kind === "check-in";
    panels.visit({
      kind: "item",
      fresh: true,
      base: trip,
      travelerId,
      initial: {
        ...quickItem(
          arriving ? stay.checkIn : stay.checkOut,
          time || (arriving ? "15:00" : "11:00"),
          arriving ? "Check in" : "Check out",
        ),
        notes: detailsOf(hotel).values.title,
      },
    });
  }
  const name = details ? details.values.title.trim() || details.activity.name : "Choosing a hotel";
  return (
    <ItemPanel
      panels={panels}
      saves={saves}
      status={status}
      id={id}
      label={name}
      title={
        <NameHeading
          key={about}
          name={name}
          kind="hotel"
          subcategory={details?.activity.subcategory}
          colors={colors}
          disabled={busy}
          rename={details && (!several || shown) ? (title) => details.change({ title }) : undefined}
        />
      }
      problem={activity && <EditProblem activity={activity} edits={edits} busy={busy} />}
      beside={
        <>
          {" "}
          {several && comparison && (
            <StayComparison
              plan={plan}
              place={comparison}
              active={hotel}
              disabled={busy}
              detailsOf={detailsOf}
              open={openHotel}
              choose={(id) => act({ ...plan, stay: chooseHotel(stay, id) })}
            />
          )}
          {removing && (
            <RemoveDialog
              name={!stay.primaryActivityId ? "stay" : name}
              busy={busy}
              close={() => setRemoving(false)}
              remove={async () => {
                setRemoving(false);
                await removeVisit(item);
              }}
            >
              <p>{dateRange(stay)}</p>
              {stay.bookings.map((booking) => (
                <strong key={booking.activityId}>
                  {[detailsOf(booking.activityId).values.title, booking.reference]
                    .filter(Boolean)
                    .join(" · ")}{" "}
                  · Your booking won’t be canceled.
                </strong>
              ))}
            </RemoveDialog>
          )}
        </>
      }
    >
      <StayLines
        trip={trip}
        plan={plan}
        hotel={hotel}
        placed
        detailsOf={detailsOf}
        hotels={trip.activities.filter((a) => a.kind === "hotel")}
        window={window}
        unsaved={target.unsaved && target.base && { plan: target.unsaved, base: target.base }}
        disabled={busy}
        save={save}
        act={act}
        openHotel={(next) => {
          window.close();
          openHotel(next);
        }}
        schedule={schedule}
        remove={() => setRemoving(true)}
      />
    </ItemPanel>
  );
}
