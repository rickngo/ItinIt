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
import type { VisitAction } from "@/lib/planning";
import { message } from "../ui/message";
import { useItineraryNames } from "./ItineraryNames";

export type PlanMode = "new" | "preview" | "edit" | "move" | "remove" | "attendance" | "independent";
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
  onSwitch: (id: string) => void;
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

/** The draft of separate plans: when, who, and what happens to the visits in between. */
export function useSplitForm(props: SplitFormProps) {
  const { trip, initial, day, startTime, viewer, selfId, busy, onSave, fromVisit } = props;
  const labels = useItineraryNames();
  const [mode, setMode] = useState<PlanMode>(props.mode ?? "new");
  const visit = trip.visits.find((v) => v.id === fromVisit);
  const seed =
    initial?.time ??
    visit?.time ??
    makeRange(day, startTime ?? "10:00", null, zoneForClock(travelClock(trip), day, startTime ?? "10:00"));
  const [start, setStart] = useState(() => localEndpoint(seed.start));
  const [end, setEnd] = useState(() => localEndpoint(seed.end));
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
  const separate = initial?.paths.slice(1) ?? [];
  const [pathId, setPathId] = useState(
    current && current !== initial?.paths[0] ? current.id : separate[0]?.id,
  );
  const path = separate.find((p) => p.id === pathId);
  const [members, setMembers] = useState(path?.travelerIds ?? []);
  const attending = visit ? attendees(trip, visit) : [];
  const [selected, setSelected] = useState(attending);
  const entries = useMemo(() => new Map(agendaItems(trip).map((i) => [i.id, i])), [trip]);
  const label = (id: string) => itemTitle(entries.get(id)!);
  const names = (ids: string[]) => travelerNames({ ...trip, travelers: people }, ids, selfId);
  const planName = (p: Split["paths"][number]) => names(p.travelerIds) || p.name;
  const mine = viewer.id === selfId;
  /** Saves the plans that `next` makes, and says what is wrong when it can’t. */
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
    choices,
    current,
    end,
    error,
    guests,
    joining,
    keep,
    label,
    labels,
    members,
    mine,
    mode,
    names,
    path,
    pathId,
    pending,
    people,
    planName,
    saving,
    selected,
    separate,
    setAction,
    setAddOpen,
    setChoices,
    setEnd,
    setError,
    setGuests,
    setJoining,
    setKeep,
    setMembers,
    setMode,
    setPathId,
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
