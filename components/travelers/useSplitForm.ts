import { useMemo, useState } from "react";
import {
  agendaItems,
  attendees,
  itemTitle,
  localEndpoint,
  makeRange,
  pathFor,
  type Split,
  ticketEndpoint,
  type Traveler,
  travelerNames,
  type Trip,
  travelClock,
  zoneForClock,
} from "@/lib/model";
import { splitVisits, type VisitAction } from "@/lib/planning";
import { message } from "../ui/message";
import { useItineraryNames } from "./ItineraryNames";

export type PlanMode = "new" | "edit" | "end" | "attendance" | "independent";
export type SplitFormProps = {
  trip: Trip;
  viewer: Traveler;
  selfId?: string;
  initial?: Split;
  fromVisit?: string;
  day: string;
  startTime?: string;
  busy: boolean;
  mode?: PlanMode;
  onSave: (next: Trip, notice: string) => Promise<void>;
  onCancel: () => void;
};

function period(trip: Trip, date: string, start: string, until: string, end: string) {
  try {
    const time = {
      start: ticketEndpoint(date, start, zoneForClock(travelClock(trip), date, start)),
      end: ticketEndpoint(until, end, zoneForClock(travelClock(trip), until, end)),
    };
    if (Date.parse(time.start.instant) < Date.parse(time.end.instant)) return time;
  } catch {
    /* Incomplete inputs and skipped hours have no preview. */
  }
}

export function useSplitForm(props: SplitFormProps) {
  const { trip, initial, day, startTime, viewer, selfId, busy, onSave, fromVisit } = props;
  const labels = useItineraryNames();
  const [mode, setMode] = useState<PlanMode>(props.mode ?? "new");
  const visit = trip.visits.find((v) => v.id === fromVisit);
  const seed =
    initial?.time ??
    visit?.time ??
    makeRange(day, startTime ?? "10:00", null, zoneForClock(travelClock(trip), day, startTime ?? "10:00"));
  const [start, changeStart] = useState(() => localEndpoint(seed.start));
  const [end, setEnd] = useState(() => localEndpoint(seed.end));
  const setStart = (next: typeof start) => {
    if (next.date !== start.date && (start.date === end.date || end.date < next.date))
      setEnd({ ...end, date: next.date });
    changeStart(next);
  };
  const [groups, setGroups] = useState(() => initial?.paths.map((p) => p.travelerIds) ?? []);
  const [carry, setCarry] = useState(() => !!initial && splitVisits(trip, initial).length > 0);
  const time = period(trip, start.date, start.time, end.date, end.time);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [guests, setGuests] = useState<Traveler[]>(() =>
    !trip.travelers.length && mode === "new" ? [viewer] : [],
  );
  const people = [...trip.travelers.map((p) => ({ ...p, name: labels.get(p.id) ?? p.name })), ...guests];
  const [addOpen, setAddOpen] = useState(people.length < 2);
  const [joining, setJoining] = useState([viewer.id]);
  const [action, setAction] = useState<VisitAction>("fresh");
  const [keep, setKeep] = useState(true);
  const [choices, setChoices] = useState<Record<string, VisitAction>>({});
  const [unschedule, setUnschedule] = useState(false);
  const current = initial && pathFor(initial, viewer.id);
  const attending = visit ? attendees(trip, visit) : [];
  const [selected, setSelected] = useState(attending);
  const entries = useMemo(() => new Map(agendaItems(trip).map((i) => [i.id, i])), [trip]);
  const label = (id: string) => itemTitle(entries.get(id)!);
  const names = (ids: string[]) => travelerNames({ ...trip, travelers: people }, ids, selfId);
  const mine = viewer.id === selfId;
  const saving = (next: () => Trip, notice: string) => async () => {
    if (busy) return;
    setError("");
    try {
      await onSave(next(), notice);
    } catch (e) {
      setError(message(e, "Couldn’t save. Try again."));
    }
  };

  return {
    ...props,
    action,
    addOpen,
    attending,
    carry,
    choices,
    current,
    end,
    error,
    groups,
    guests,
    joining,
    keep,
    label,
    labels,
    mine,
    mode,
    names,
    pending,
    people,
    saving,
    selected,
    setAction,
    setAddOpen,
    setCarry,
    setChoices,
    setEnd,
    setError,
    setGroups,
    setGuests,
    setJoining,
    setKeep,
    setMode,
    setPending,
    setSelected,
    setStart,
    setUnschedule,
    start,
    time,
    unschedule,
    visit,
  };
}
export type SplitFormState = ReturnType<typeof useSplitForm>;
