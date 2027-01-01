import { dateRange } from "@/lib/stays";
import { commitmentName } from "@/lib/editQuestions";
import {
  type AgendaItem,
  endpointLabel,
  formatTime,
  isTimed,
  travelerNames,
  type Trip,
  zoneOf,
} from "@/lib/model";
import { dayName } from "../../ui/dayName";
import type { useTripView } from "../useTripView";

/** Says where an item is now, and who and which bookings that touches. */
export function placementNotice(trip: Trip, { identity, labels }: ReturnType<typeof useTripView>) {
  function bookingNotice(item: AgendaItem) {
    if (item.kind === "stay" && item.reservedStay) return " · Reserved for " + dateRange(item.reservedStay);
    const original = isTimed(item) ? item.mismatchedBookings[0]?.ticketTime : undefined;
    return original ? " · Reserved for " + endpointLabel(original.start) : "";
  }
  function attendanceNotice(item: AgendaItem) {
    if (!isTimed(item) || !item.unusualAttendance || !item.attendeeIds.length) return "";
    return " · Updated for " + travelerNames(trip, item.attendeeIds, identity, labels);
  }
  const placement = (item: AgendaItem) =>
    commitmentName(item) +
    " · " +
    dayName("day" in item && item.day && zoneOf(item.day) ? item.day : item.date) +
    (item.time ? " · " + formatTime(item.time) : item.kind === "idea" ? " · Anytime" : "") +
    bookingNotice(item) +
    attendanceNotice(item);

  return { attendanceNotice, bookingNotice, placement };
}
