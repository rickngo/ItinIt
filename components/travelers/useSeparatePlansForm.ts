import { useMemo, useReducer } from "react";
import {
  type ItemId,
  type TravelerId,
  byId,
  agendaItems,
  attendees,
  itemTitle,
  pathFor,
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

function period(trip: Trip, { start, end }: SeparatePlansDraft) {
  const clock = travelClock(trip);
  try {
    const time = {
      start: ticketEndpoint(start.date, start.time, zoneForClock(clock, start.date, start.time)),
      end: ticketEndpoint(end.date, end.time, zoneForClock(clock, end.date, end.time)),
    };
    if (Date.parse(time.start.instant) < Date.parse(time.end.instant)) return time;
  } catch {
    /* Incomplete inputs and skipped hours have no preview. */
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
    time: period(trip, draft),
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
