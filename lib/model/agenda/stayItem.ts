import type { Stay, StayItem } from "../schema";
import { differentStayDates, stayStatus } from "../trip";
import type { AgendaView } from "./view";

const undecided = { location: "", region: "", url: "", activityNotes: "" };

export function stayItem({ base }: AgendaView, stay: Stay): StayItem {
  const chosen = stay.primaryActivityId;
  const status = stayStatus(stay);
  return {
    ...(chosen ? base(chosen) : { ...undecided, title: status }),
    category: "stay",
    activityId: chosen ?? undefined,
    id: stay.id,
    kind: "stay",
    comparing: !chosen,
    date: stay.checkIn,
    endDate: stay.checkOut,
    time: null,
    endTime: null,
    notes: stay.notes || "",
    attendeeIds: stay.travelerIds,
    bookingReference: stay.bookings.find((b) => b.activityId === chosen)?.reference,
    booked: status === "Booked",
    reservedStay: differentStayDates(stay),
  };
}
