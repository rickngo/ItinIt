import { defaultGuests } from "../accommodation";
import {
  activityVisit,
  addDays,
  agendaItems,
  clockFields,
  fitsSplit,
  inZone,
  type ItemDraft,
  makeRange,
  newId,
  newRow,
  pathFor,
  type SavedActivity,
  type TimedVisit,
  type TimeRange,
  travelClock,
  type TravelClock,
  type Trip,
  type VisitItem,
  zoneAtInstant,
  zoneForClock,
} from "../model";
import { setVisitPath } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { emptyParent, moveInside } from "./parents";
import { activityFields, removePlacement } from "./records";
import { saveStay } from "./stays";

type Timed = ItemDraft & { date: string; time: string };
type Before = { visit?: TimedVisit; item?: VisitItem };

const isTimedDraft = (draft: ItemDraft): draft is Timed => !!draft.date && !!draft.time;

function checkDraft(draft: ItemDraft) {
  if (draft.category === "transport") throw Error("Transport is saved as a journey.");
  if (draft.holds && !isTimedDraft(draft)) throw Error("Give a parent activity a start and an end.");
  if (draft.holds && draft.pathId)
    throw Error("Share this visit with everyone before making it a parent activity.");
}

/** Scheduling a saved activity never writes to it, and a choice only names the slot. */
function activityOf(t: Trip, draft: ItemDraft): SavedActivity {
  const choice = !!draft.options?.length;
  const saved = t.activities.find((a) => a.id === (draft.activityId ?? draft.id));
  if (saved && (draft.date || choice)) return saved;
  const fields = activityFields(t, draft);
  if (saved) return Object.assign(saved, fields);
  const added = { ...newRow(t), ...fields };
  if (!choice) t.activities.push(added);
  return added;
}

function addStay(t: Trip, draft: ItemDraft & { date: string }, hotel: SavedActivity, travelerId?: string) {
  return saveStay(t, {
    ...newRow(t),
    travelerIds: defaultGuests(t, travelerId, draft.date, hotel.policyIn),
    activityId: hotel.id,
    checkIn: draft.date,
    checkOut: draft.endDate || addDays(draft.date, 1),
    notes: draft.notes,
    bookings: draft.booked ? [{ activityId: hotel.id, reference: draft.bookingReference }] : [],
  });
}

function addIdea(t: Trip, id: string, draft: ItemDraft & { date: string }, activityId: string) {
  t.dayIdeas.push({
    ...newRow(t, id),
    activityId,
    order: t.dayIdeas.length,
    notes: draft.notes || undefined,
    placement: draft.parentId
      ? { kind: "parent", parentId: draft.parentId }
      : { kind: "day", date: draft.date },
  });
}

function visitPlan(t: Trip, draft: ItemDraft, source: SavedActivity): TimedVisit["plan"] {
  const options = draft.options ?? [];
  if (!options.length) return { kind: "activity", activityId: source.id };
  for (const { id, title } of options) {
    if (!title.trim()) throw Error("Name each option.");
    if (!t.activities.some((a) => a.id === id))
      t.activities.push({
        ...newRow(t, id),
        name: title.trim(),
        kind: draft.category,
        regionId: source.regionId,
      });
  }
  return {
    kind: "choice",
    label: draft.title.trim(),
    candidateActivityIds: options.map((o) => o.id),
    primaryActivityId: draft.primaryOptionId ?? null,
  };
}

function enteredTicket(clock: TravelClock, draft: ItemDraft) {
  const ticket = draft.useTicketTime ? draft.ticketTime : undefined;
  if (!ticket || draft.ticketZoneChosen) return ticket;
  // Entered in the writer's own zone, without choosing it. The day and hours are what counts.
  const { date, time } = clockFields(ticket);
  return inZone(ticket, zoneForClock(clock, date, time));
}

function visitTime(
  clock: TravelClock,
  draft: Timed,
  { visit, item }: Before,
  ticket?: TimeRange,
  suggestedDuration?: number,
): TimeRange {
  if (ticket) {
    const zone = zoneAtInstant(clock, ticket.start.instant);
    return { start: { ...ticket.start, zone }, end: { ...ticket.end, zone } };
  }
  const zone = zoneForClock(clock, draft.date, draft.time);
  if (!visit || item?.time !== draft.time || item.endTime !== draft.endTime)
    return makeRange(draft.date, draft.time, draft.endTime, zone, suggestedDuration);
  return item.date === draft.date
    ? structuredClone(visit.time)
    : moveRange(visit.time, draft.date, draft.time, zone);
}

function visitBookings(
  draft: ItemDraft,
  plan: TimedVisit["plan"],
  { visit, item }: Before,
  time: TimeRange,
  ticket?: TimeRange,
): TimedVisit["bookings"] {
  const choice = plan.kind === "choice";
  const edited = choice
    ? draft.bookedActivityId
    : draft.booked
      ? draft.bookedActivityId || plan.activityId
      : undefined;
  const before = (id: string) => visit?.bookings.find((b) => b.activityId === id);
  const bookings: TimedVisit["bookings"] = [];
  if (edited) {
    const previous = before(edited);
    // Unless it was entered again, a confirmation stays exactly as it was saved.
    bookings.push({
      activityId: edited,
      reference: draft.bookingReference,
      ticketTime: ticket ?? previous?.ticketTime ?? draft.ticketTime,
      zoneChosen: (previous && !ticket ? previous.zoneChosen : draft.ticketZoneChosen) || undefined,
    });
  }
  // The booking editor edits the first reservation. The other candidates keep theirs.
  if (choice)
    for (const booking of draft.optionBookings ?? item?.optionBookings?.slice(1) ?? [])
      if (plan.candidateActivityIds.includes(booking.activityId) && booking.activityId !== edited)
        bookings.push({ ...booking });
  return bookings.map((booking) => {
    const previous = before(booking.activityId);
    const ticketTime =
      booking.ticketTime ?? structuredClone(previous?.ticketTime ?? (previous ? visit!.time : time));
    return { ...booking, ticketTime };
  });
}

function addVisit(
  t: Trip,
  id: string,
  draft: Timed,
  source: SavedActivity,
  before: Before,
  travelerId?: string,
) {
  const plan = visitPlan(t, draft, source);
  const clock = travelClock(t);
  const ticket = enteredTicket(clock, draft);
  const suggested = plan.kind === "choice" ? undefined : source.suggestedDuration;
  const time = visitTime(clock, draft, before, ticket, suggested);
  if (before.visit?.holds && draft.holds) moveInside(t, id, before.visit.time, time);
  const pathBefore = before.item?.pathId;
  const samePath = pathBefore && (draft.pathId === undefined || draft.pathId === pathBefore);
  const visit: TimedVisit = {
    ...newRow(t, id),
    attendance: samePath ? before.visit?.attendance : undefined,
    plan,
    ...(draft.holds ? { holds: true } : {}),
    ...(draft.parentId ? { parentId: draft.parentId } : {}),
    time,
    notes: draft.notes,
    bookings: visitBookings(draft, plan, before, time, ticket),
  };
  t.visits.push(visit);
  if (before.visit || !travelerId || draft.pathId !== undefined) return;
  const split = t.splits.find((s) => fitsSplit(s.time, time));
  if (split && activityVisit(t, visit)) setVisitPath(t, id, pathFor(split, travelerId)?.id);
}

export function applyItem(trip: Trip, draft: ItemDraft, travelerId?: string): Trip {
  checkDraft(draft);
  const t = structuredClone(trip);
  const original = agendaItems(trip).find((i) => i.id === draft.id);
  if (original?.kind === "stay") throw Error("Open the stay to edit its dates and reservations.");
  const item = original?.kind === "visit" ? original : undefined;
  const before: Before = { item, visit: item && trip.visits.find((v) => v.id === item.id) };
  if (item?.booked && !isTimedDraft(draft) && draft.date)
    throw Error("Keep a time for this booking or remove the booking first.");
  const source = activityOf(t, draft);
  const id = original?.id ?? newId();
  if (before.visit?.holds && !draft.holds) emptyParent(t, id, before.visit.time, draft.inside);
  if (original) removePlacement(t, id);
  if (item?.pathId || draft.pathId)
    setVisitPath(
      t,
      id,
      isTimedDraft(draft) ? (draft.pathId === undefined ? item?.pathId : draft.pathId) : null,
    );
  if (draft.date && draft.category === "hotel")
    return addStay(t, { ...draft, date: draft.date }, source, travelerId);
  if (isTimedDraft(draft)) addVisit(t, id, draft, source, before, travelerId);
  else if (draft.date) addIdea(t, id, { ...draft, date: draft.date }, source.id);
  finishTravelEdit(trip, t);
  return t;
}
