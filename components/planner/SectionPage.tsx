"use client";

import { coverage, everyonesNights } from "@/lib/stays";
import { saveStay } from "@/lib/planning";
import { ActivityList } from "../library/ActivityList";
import { PlacesToStay } from "../library/PlacesToStay";
import { Stays } from "../stays/Stays";
import { TransportList } from "../transport/Transport";
import { ProfileSwitch } from "./header/ProfileSwitch";
import type { Planner } from "./usePlanner";
import { sure } from "@/lib/sure";

type Props = Pick<
  Planner,
  | "app"
  | "view"
  | "page"
  | "agenda"
  | "panels"
  | "openers"
  | "saving"
  | "changes"
  | "notices"
  | "library"
  | "interest"
>;

function StaysPage({
  view,
  page,
  agenda,
  panels,
  openers,
  saving,
  changes,
  notices,
  library,
  interest,
}: Props) {
  const { travelerId, trip } = view;
  const { jump, navigate, overview, workingDay } = page;
  const { actions, memory } = library;
  return (
    <>
      <Stays
        key={trip.id + "/" + (overview || travelerId)}
        onDeparture={() => {
          navigate("agenda");
          jump(trip.endDate);
        }}
        workingDay={workingDay}
        trip={trip}
        disabled={saving.busy}
        person={travelerId}
        everyone={overview}
        profiles={<ProfileSwitch view={view} page={page} agenda={agenda} />}
        selected={panels.stay?.id ?? panels.active?.initial.id}
        comparisonRef={panels.setComparison}
        onEdit={(id) => panels.switchTo({ kind: "stay", id })}
        onDates={(id, dates) => {
          const moved = sure(trip.stays.find((s) => s.id === id));
          changes
            .changeStay(saveStay(trip, { ...moved, ...dates }), trip, id)
            .catch((e: unknown) => notices.report("move this stay", e));
        }}
        onAdd={openers.addStay}
      />
      <PlacesToStay
        key={overview ? "" : travelerId}
        trip={trip}
        travelerId={overview ? undefined : travelerId}
        viewer={interest.viewer}
        memory={memory}
        open={actions.selected}
        disabled={saving.busy}
        create={openers.addPlaceToStay}
        onEdit={openers.edit}
        onFill={actions.fill}
        onAdd={(id) => openers.addStay(workingDay, id)}
        onOpen={(id, placeToStay) => panels.switchTo({ kind: "stay", id, placeToStay })}
        onCompare={(ids) => {
          const nights = overview ? everyonesNights(trip) : coverage(trip, travelerId);
          const open = nights.find((n) => n.status === "No stay yet");
          openers.compareStays(open?.day ?? workingDay, ids);
        }}
      />
    </>
  );
}

export function SectionPage(props: Props) {
  const { app, view, page, agenda, panels, openers, saving, library, interest } = props;
  const { colors, items, travelerId, trip } = view;
  switch (page.tab) {
    case "agenda":
      return null;
    case "stay":
      return <StaysPage {...props} />;
    case "activity":
      return (
        <ActivityList
          trip={trip}
          items={items}
          actions={library.actions}
          memory={library.memory}
          colors={colors}
          look={app.appearance.dark ? "dark" : "light"}
          interest={interest}
          disabled={saving.busy}
          recent={library.recent}
          dismissRecent={library.dismissRecent}
        />
      );
    case "transport":
      return (
        <TransportList
          trip={trip}
          person={page.overview ? undefined : travelerId}
          searches={library.searches}
          colors={colors}
          disabled={saving.busy}
          profiles={<ProfileSwitch view={view} page={page} agenda={agenda} />}
          selected={panels.transport?.id}
          onAdd={() => openers.addTransport()}
          onOpen={(transport) => openers.openTransport(transport)}
        />
      );
  }
}
