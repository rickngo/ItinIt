import { defaultGuests, quoteFromPlace } from "../stays";
import {
  asId,
  type IdeaId,
  type VisitId,
  type TravelerId,
  type ActivityId,
  activityVisit,
  addDays,
  agendaItems,
  calendarDays,
  clockFields,
  fitsSeparatePlans,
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
  zoneToKeep,
} from "../model";
import { setVisitPath } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { emptyParent, moveInside } from "./parents";
import { activityFields, removePlacement, savedKind } from "./records";
import { saveStay } from "./stays";
import { sure } from "../sure";

type Timed = ItemDraft & { date: string; time: string };
type Before = { visit?: TimedVisit; item?: VisitItem };

const isTimedDraft = (draft: ItemDraft): draft is Timed => !!draft.date && !!draft.time;

function checkDraft(draft: ItemDraft) {
  savedKind(draft.category);
  if (draft.holds && !isTimedDraft(draft)) throw Error("Give a parent activity a start and an end.");
  if (draft.holds && draft.pathId)
    throw Error("Share this visit with everyone before making it a parent activity.");
}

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

function addStay(
  t: Trip,
  draft: ItemDraft & { date: string },
  placeToStay: SavedActivity,
  travelerId?: TravelerId,
) {
  const checkOut = draft.endDate || addDays(draft.date, 1);
  const quote = quoteFromPlace(placeToStay, { checkIn: draft.date, checkOut });
  return saveStay(t, {
    ...newRow(t),
    travelerIds: defaultGuests(t, travelerId, draft.date, placeToStay.policyIn),
    options: [{ activityId: placeToStay.id, ...(quote && { quote }) }],
    primaryActivityId: placeToStay.id,
    checkIn: draft.date,
    checkOut,
    notes: draft.notes,
    bookings: draft.booked ? [{ activityId: placeToStay.id, reference: draft.bookingReference }] : [],
  });
}

const onlySome = (t: Trip, ids: TravelerId[] = []) =>
  ids.length && ids.length < t.travelers.length ? ids : undefined;

function addIdea(t: Trip, id: IdeaId, draft: ItemDraft & { date: string }, activityId: ActivityId) {
  t.dayIdeas.push({
    ...newRow(t, id),
    activityId,
    order: t.dayIdeas.length,
    notes: draft.notes || undefined,
    placement: draft.parentId
      ? { kind: "parent", parentId: draft.parentId }
      : {
          kind: "day",
          date: draft.date,
          zone: zoneToKeep(calendarDays(travelClock(t), t), draft.date, draft.agendaZone),
          travelerIds: draft.pathId === null ? undefined : onlySome(t, draft.attendeeIds),
        },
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
        kind: source.kind,
        region: source.region,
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
  const zone = zoneForClock(clock, draft.date, draft.time, draft.agendaZone);
  if (!visit || item?.time !== draft.time || item.endTime !== draft.endTime)
    return makeRange(draft.date, draft.time, draft.endTime, zone, suggestedDuration);
  const before = visit.time.start.zone;
  const otherDay = zone !== before && zoneForClock(clock, draft.date, draft.time, before) === before;
  return item.date === draft.date && !otherDay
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
    bookings.push({
      activityId: edited,
      reference: draft.bookingReference,
      ticketTime: ticket ?? previous?.ticketTime ?? draft.ticketTime,
      zoneChosen: (previous && !ticket ? previous.zoneChosen : draft.ticketZoneChosen) || undefined,
    });
  }
  if (choice)
    for (const booking of draft.optionBookings ?? item?.optionBookings?.slice(1) ?? [])
      if (plan.candidateActivityIds.includes(booking.activityId) && booking.activityId !== edited)
        bookings.push({ ...booking });
  return bookings.map((booking) => {
    const previous = before(booking.activityId);
    const ticketTime =
      booking.ticketTime ?? structuredClone(previous?.ticketTime ?? (previous ? sure(visit).time : time));
    return { ...booking, ticketTime };
  });
}

function addVisit(
  t: Trip,
  id: VisitId,
  draft: Timed,
  source: SavedActivity,
  before: Before,
  travelerId?: TravelerId,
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
  setVisitPath(t, visit, draft.pathId === undefined ? pathBefore : draft.pathId);
  if (before.visit || !travelerId || draft.pathId !== undefined) return;
  const separatePlans = t.separatePlans.find((s) => fitsSeparatePlans(s.time, time));
  if (separatePlans && activityVisit(visit)) setVisitPath(t, visit, pathFor(separatePlans, travelerId)?.id);
}

export function applyItem(trip: Trip, draft: ItemDraft, travelerId?: TravelerId): Trip {
  checkDraft(draft);
  const t = structuredClone(trip);
  const original = agendaItems(trip).find((i) => i.id === draft.id);
  if (original?.kind === "stay") throw Error("Open the stay to edit its dates and reservations.");
  const item = original?.kind === "visit" ? original : undefined;
  const before: Before = { item, visit: item && trip.visits.find((v) => v.id === item.id) };
  if (item?.booked && !isTimedDraft(draft) && draft.date)
    throw Error("Keep a time for this booking or remove the booking first.");
  const source = activityOf(t, draft);
  const id = asId(original?.id ?? newId());
  if (before.visit?.holds && !draft.holds) emptyParent(t, id, before.visit.time, draft.inside);
  if (original) removePlacement(t, id);
  if (draft.date && draft.category === "stay")
    return addStay(t, { ...draft, date: draft.date }, source, travelerId);
  if (isTimedDraft(draft)) addVisit(t, id, draft, source, before, travelerId);
  else if (draft.date) addIdea(t, id, { ...draft, date: draft.date }, source.id);
  finishTravelEdit(trip, t);
  return t;
}
