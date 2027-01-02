import { bookingZoneKept } from "../clock";
import type { ActivityId } from "../ids";
import { pathFor, samePeople } from "../people";
import type { TimedVisit, VisitItem } from "../schema";
import { clockFields, differentTicketTime, fitsSeparatePlans, timeOverlaps } from "../time";
import { firstOf } from "../../sure";
import { inHours, zoneOfMost, zoneOn } from "./clocks";
import type { Conflicts } from "./conflicts";
import { activityVisit } from "./kinds";
import type { AgendaView } from "./view";

type Booking = TimedVisit["bookings"][number];

const shownActivity = ({ plan }: TimedVisit): ActivityId =>
  plan.kind === "activity" ? plan.activityId : plan.primaryActivityId || firstOf(plan.candidateActivityIds);

function attendance({ going, pathOf, trip, viewer: { person } }: AgendaView, visit: TimedVisit) {
  const attendeeIds = going(visit);
  const path = pathOf(visit);
  const separatePlans = activityVisit(visit)
    ? trip.separatePlans.find(({ time }) => timeOverlaps(time, visit.time))
    : undefined;
  const usual = separatePlans && person ? pathFor(separatePlans, person) : path;
  return {
    pathId: path?.id,
    attendeeIds,
    unusualAttendance: !!separatePlans && (!usual || !samePeople(attendeeIds, usual.travelerIds)),
    crossing: !!separatePlans && !fitsSeparatePlans(separatePlans.time, visit.time),
  };
}

function bookings({ clocks, going, viewer }: AgendaView, visit: TimedVisit) {
  const ticketOf = (booking: Booking) => {
    const { ticketTime } = booking;
    if (!ticketTime || bookingZoneKept(visit, booking)) return ticketTime;
    const zone = zoneOfMost(viewer, clocks, going(visit), (id) => zoneOn(clocks.of(id), ticketTime));
    return inHours(ticketTime, zone);
  };
  const [first] = visit.bookings;
  return {
    booked: !!first,
    bookedActivityId: first?.activityId,
    bookingReference: first?.reference,
    ticketTime: first && ticketOf(first),
    ticketZoneChosen: first && bookingZoneKept(visit, first),
    mismatchedBookings: visit.bookings.flatMap((booking) =>
      booking.ticketTime && differentTicketTime(booking.ticketTime, visit.time)
        ? [{ ...booking, ticketTime: ticketOf(booking) }]
        : [],
    ),
  };
}

function choice({ base }: AgendaView, { bookings, plan }: TimedVisit) {
  if (plan.kind === "activity") return {};
  return {
    title: plan.label,
    optionBookings: bookings,
    options: plan.candidateActivityIds.map((id) => ({ id, title: base(id).title })),
    primaryOptionId: plan.primaryActivityId,
  };
}

export function visitItem(view: AgendaView, conflicts: Conflicts, visit: TimedVisit): VisitItem {
  const { start, end } = visit.time;
  const agendaZone = view.zoneOf(visit);
  const time =
    view.fixed(visit) && agendaZone !== start.zone
      ? { start: { ...start, zone: agendaZone }, end: { ...end, zone: agendaZone } }
      : visit.time;
  const fields = clockFields(time);
  const booked = bookings(view, visit);
  return {
    ...view.base(shownActivity(visit)),
    id: visit.id,
    kind: "visit",
    ...fields,
    ...view.onDay(fields.date, time.start.instant),
    agendaZone,
    notes: visit.notes || "",
    holds: visit.holds,
    parentId: visit.parentId,
    ...attendance(view, visit),
    ...booked,
    ticketTime: booked.ticketTime ?? (booked.booked ? time : undefined),
    ...conflicts(visit.id),
    ...choice(view, visit),
  };
}
