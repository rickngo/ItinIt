import type { LegItem } from "../schema";
import { clockFields, differentTicketTime, localEndpoint } from "../time";
import { modeOf } from "../transport";
import type { Conflicts } from "./conflicts";
import type { AgendaView, Ride } from "./view";

export function legItem(view: AgendaView, conflicts: Conflicts, { leg, time }: Ride): LegItem {
  const mode = modeOf(view.trip, leg);
  const { booking, route } = leg;
  const { start, end } = leg.time;
  const ticket = booking && (booking.ticketTime ?? leg.time);
  return {
    id: leg.id,
    kind: "leg",
    category: "transport",
    title: mode.name,
    subcategory: mode.type,
    activityNotes: mode.notes ?? "",
    url: mode.website ?? "",
    notes: leg.notes ?? "",
    ...clockFields(time),
    agendaZone: time.start.zone,
    departure: start,
    arrival: end,
    landing: mode.type === "Flight" ? end : undefined,
    route,
    attendeeIds: view.going(leg),
    unusualAttendance: !!leg.travelerIds,
    booked: !!booking,
    bookingReference: booking?.reference,
    ticketTime: ticket,
    mismatchedBookings:
      booking && ticket && differentTicketTime(ticket, leg.time) ? [{ ...booking, ticketTime: ticket }] : [],
    ...conflicts(leg.id),
    ...view.onDay(localEndpoint(time.start).date, time.start.instant),
  };
}
