import type { ActivityId, TravelerId } from "../ids";
import type { TravelClock } from "../clock";
import { ideaPeople } from "../people";
import type { AgendaItem, Trip } from "../schema";
import { staysFor, stayStatus } from "../trip";
import { agendaConflicts } from "./conflicts";
import { ideaItem } from "./ideaItem";
import { legItem } from "./legItem";
import { stayItem } from "./stayItem";
import { agendaView } from "./view";
import { visitItem } from "./visitItem";

export function agendaItems(
  trip: Trip,
  person?: TravelerId,
  follows?: TravelerId,
  own?: TravelClock,
): AgendaItem[] {
  const view = agendaView(trip, { person, follows, own });
  const conflicts = agendaConflicts(view);
  const ideas = trip.dayIdeas.filter((idea) => !person || (ideaPeople(idea)?.includes(person) ?? true));
  return [
    ...ideas.toSorted((a, b) => a.order - b.order).map((idea) => ideaItem(view, idea)),
    ...view.visits.map((visit) => visitItem(view, conflicts, visit)),
    ...view.rides.map((ride) => legItem(view, conflicts, ride)),
    ...staysFor(trip, person).map((stay) => stayItem(view, stay)),
  ];
}

export const agendaItem = (trip: Trip, id: string | undefined, person?: TravelerId) =>
  agendaItems(trip, person).find((item) => item.id === id);

export function planName({ visits, dayIdeas, stays, activities }: Trip, id: string) {
  const nameOf = (activityId?: ActivityId) => activities.find((a) => a.id === activityId)?.name;
  const stay = stays.find((s) => s.id === id);
  if (stay) return stay.primaryActivityId ? nameOf(stay.primaryActivityId) : stayStatus(stay);
  const plan = visits.find((v) => v.id === id)?.plan;
  if (plan?.kind === "choice") return plan.label;
  return nameOf(plan?.activityId ?? dayIdeas.find((i) => i.id === id)?.activityId);
}
