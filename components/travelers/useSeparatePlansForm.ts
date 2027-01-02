import { useMemo, useReducer } from "react";
import {
  type ItemId,
  type TravelerId,
  byId,
  agendaItems,
  attendees,
  crossesZones,
  itemTitle,
  pathFor,
  type SeparatePlans,
  ticketEndpoint,
  travelerNames,
  type Trip,
  travelClock,
  zoneForClock,
} from "@/lib/model";
import { message } from "../ui/message";
import { useItineraryNames } from "./ItineraryNames";
import {
  changeSeparatePlans,
  type Clock,
  openSeparatePlans,
  type SeparatePlansChange,
  type SeparatePlansDraft,
  type SeparatePlansStart,
} from "./separatePlansDraft";
import { sure } from "@/lib/sure";

export type SeparatePlansFormProps = SeparatePlansStart & {
  selfId?: TravelerId;
  busy: boolean;
  onSave: (next: Trip, notice: string) => Promise<void>;
  onCancel: () => void;
};

function period(trip: Trip, { start, end }: SeparatePlansDraft, initial?: SeparatePlans) {
  const clock = travelClock(trip);
  const zoneFor = (edge: Clock) =>
    initial && crossesZones(initial.time) ? edge.zone : zoneForClock(clock, edge.date, edge.time);
  try {
    const time = {
      start: ticketEndpoint(start.date, start.time, zoneFor(start)),
      end: ticketEndpoint(end.date, end.time, zoneFor(end)),
    };
    if (Date.parse(time.start.instant) < Date.parse(time.end.instant)) return time;
  } catch {
    return undefined;
  }
}

export function useSeparatePlansForm(props: SeparatePlansFormProps) {
  const { trip, initial, viewer, selfId, busy, onCancel, onSave, fromVisit } = props;
  const labels = useItineraryNames();
  const [draft, change] = useReducer(changeSeparatePlans, props, openSeparatePlans);
  const fill = (values: Extract<SeparatePlansChange, { type: "fill" }>["values"]) =>
    change({ type: "fill", values });
  const visit = trip.visits.find((v) => v.id === fromVisit);
  const people = [
    ...trip.travelers.map((p) => ({ ...p, name: labels.get(p.id) ?? p.name })),
    ...draft.guests,
  ];
  const items = useMemo(() => byId(agendaItems(trip)), [trip]);
  const saving = (next: () => Trip, notice: string) => async () => {
    if (busy) return;
    fill({ error: "" });
    try {
      await onSave(next(), notice);
    } catch (e) {
      fill({ error: message(e, "Couldn’t save. Try again.") });
    }
  };
  return {
    trip,
    viewer,
    selfId,
    busy,
    onCancel,
    fromVisit,
    draft,
    change,
    fill,
    time: period(trip, draft, initial),
    visit,
    attending: visit ? attendees(trip, visit) : [],
    current: initial && pathFor(initial, viewer.id),
    people,
    mine: viewer.id === selfId,
    viewerName: labels.get(viewer.id) ?? viewer.name,
    label: (id: ItemId) => itemTitle(sure(items.get(id))),
    names: (ids: TravelerId[]) => travelerNames({ ...trip, travelers: people }, ids, selfId),
    saving,
  };
}
export type SeparatePlansFormState = ReturnType<typeof useSeparatePlansForm>;
