import { dayIn, zoneToKeep } from "../days";
import { ideaPeople } from "../people";
import type { DayIdea, IdeaItem, Trip } from "../schema";
import { clockFields } from "../time";
import { sure } from "../../sure";
import type { AgendaView } from "./view";

export const ideaDate = (trip: Trip, { placement }: DayIdea) =>
  placement.kind === "day"
    ? placement.date
    : clockFields(sure(trip.visits.find((visit) => visit.id === placement.parentId)).time).date;

export function ideaItem({ base, days, trip }: AgendaView, idea: DayIdea): IdeaItem {
  const { placement } = idea;
  const date = ideaDate(trip, idea);
  const zone = placement.kind === "day" ? placement.zone : undefined;
  const kept = zoneToKeep(days, date, zone);
  return {
    ...base(idea.activityId),
    id: idea.id,
    kind: "idea",
    notes: idea.notes || "",
    date,
    parentId: placement.kind === "parent" ? placement.parentId : undefined,
    attendeeIds: ideaPeople(idea),
    ...(zone && { agendaZone: zone }),
    ...(kept && { day: dayIn(date, kept) }),
  };
}
