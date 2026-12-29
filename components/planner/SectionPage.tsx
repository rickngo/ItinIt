"use client";

import { coverage } from "@/lib/accommodation";
import { saveStay } from "@/lib/planning";
import { ActivityList } from "../library/ActivityList";
import { HotelList } from "../library/HotelList";
import { Stays } from "../stays/Stays";
import { TransportList } from "../transport/Transport";
import { ProfileSwitch } from "./header/ProfileSwitch";
import type { Planner } from "./usePlanner";

type Props = Pick<
  Planner,
  "view" | "page" | "agenda" | "panels" | "openers" | "saves" | "changes" | "notices" | "library" | "interest"
>;

function StaysPage({
  view,
  page,
  agenda,
  panels,
  openers,
  saves,
  changes,
  notices,
  library,
  interest,
}: Props) {
  const { travelerId, trip } = view;
  const { jump, navigate, workingDay } = page;
  const { actions, memory } = library;
  return (
    <>
      <Stays
        key={trip.id + "/" + travelerId}
        onDeparture={() => {
          navigate("agenda");
          jump(trip.endDate);
        }}
        workingDay={workingDay}
        trip={trip}
        disabled={saves.busy}
        person={travelerId}
        profiles={<ProfileSwitch view={view} page={page} agenda={agenda} />}
        selected={panels.stay?.id ?? panels.active?.initial.id}
        comparisonRef={panels.setComparison}
        onEdit={(id) => panels.switchTo({ kind: "stay", id })}
        onDates={(id, dates) => {
          const moved = trip.stays.find((s) => s.id === id)!;
          changes
            .changeStay(saveStay(trip, { ...moved, ...dates }), trip, id)
            .catch((e: unknown) => notices.report("move this stay", e));
        }}
        onAdd={openers.addStay}
      />
      <HotelList
        key={travelerId}
        trip={trip}
        travelerId={travelerId}
        viewer={interest.viewer}
        memory={memory}
        open={actions.selected}
        disabled={saves.busy}
        create={openers.addHotel}
        onEdit={openers.edit}
        onFill={actions.fill}
        onAdd={(id) => openers.addStay(workingDay, id)}
        onOpen={(id, hotel) => panels.switchTo({ kind: "stay", id, hotel })}
        onCompare={(ids) => {
          const open = coverage(trip, travelerId).find((n) => n.status === "Needs accommodation");
          openers.compareStays(open?.day ?? workingDay, ids);
        }}
      />
    </>
  );
}

/** Activities, Stays or Transport, across the whole page. */
export function SectionPage(props: Props) {
  const { view, page, agenda, panels, openers, saves, library, interest } = props;
  const { colors, items, travelerId, trip } = view;
  switch (page.tab) {
    case "agenda":
      return null;
    case "hotel":
      return <StaysPage {...props} />;
    case "activity":
      return (
        <ActivityList
          trip={trip}
          items={items}
          actions={library.actions}
          memory={library.memory}
          colors={colors}
          interest={interest}
          disabled={saves.busy}
          recent={library.recent}
          dismissRecent={library.dismissRecent}
        />
      );
    case "transport":
      return (
        <TransportList
          trip={trip}
          person={travelerId}
          searches={library.searches}
          colors={colors}
          disabled={saves.busy}
          profiles={<ProfileSwitch view={view} page={page} agenda={agenda} />}
          selected={panels.journey?.id}
          onAdd={() => openers.addJourney()}
          onOpen={(journey) => openers.openJourney(journey)}
        />
      );
  }
}
