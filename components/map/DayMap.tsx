"use client";

import { useMemo } from "react";
import { agendaItems } from "@/lib/model";
import type { Planner } from "../planner/usePlanner";
import { DayBar } from "./DayBar";
import { dayPins, type Pin } from "./pins";
import { TripMap } from "./TripMap";

export function DayMap({
  app,
  view,
  page,
  agenda,
  panels,
  openers,
  library,
}: Pick<Planner, "app" | "view" | "page" | "agenda" | "panels" | "openers" | "library">) {
  const { trip, colors } = view;
  const { map, compact, overview, jump } = page;
  const travelerId = overview ? undefined : view.travelerId;
  const items = useMemo(
    () => agendaItems(trip, travelerId, agenda.follows),
    [trip, travelerId, agenda.follows],
  );
  const open = panels.placed ?? panels.stay ?? panels.selected;
  const findPlace = ({ activityId }: Pin) => activityId && library.actions.fill(activityId, "address");
  return (
    <div className="day-map">
      {!compact && <DayBar map={map} jump={jump} />}
      <TripMap
        trip={trip}
        pins={dayPins(trip, items, map.days, map.colors, colors)}
        view={map.days.join()}
        held={panels.sideOpen}
        look={app.appearance.dark ? "dark" : "light"}
        chosen={open?.id}
        open={({ id, day }) => openers.edit(id, day)}
        findPlace={findPlace}
      />
    </div>
  );
}
