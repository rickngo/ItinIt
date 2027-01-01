import type { ActivityId, ItemDraft, Option, TimedVisit, Trip } from "../model";
import { sure } from "../sure";

type Booking = TimedVisit["bookings"][number];

export function optionBookings(item: ItemDraft): Booking[] {
  const others = (item.optionBookings ?? []).filter((b) => b.activityId !== item.bookedActivityId);
  if (!item.bookedActivityId) return others;
  return [
    {
      activityId: item.bookedActivityId,
      reference: item.bookingReference,
      ticketTime: item.ticketTime,
      zoneChosen: item.ticketZoneChosen || undefined,
    },
    ...others,
  ];
}

export function bookingFor(item: ItemDraft, option: ActivityId): ItemDraft {
  const all = optionBookings(item);
  const booking = all.find((b) => b.activityId === option);
  return {
    ...item,
    booked: !!booking,
    bookedActivityId: booking && option,
    bookingReference: booking?.reference,
    ticketTime: booking?.ticketTime,
    ticketZoneChosen: booking?.zoneChosen,
    useTicketTime: item.bookedActivityId === option && item.useTicketTime,
    optionBookings: all.filter((b) => b.activityId !== option),
  };
}

export function addOption(item: ItemDraft, option: Option): ItemDraft {
  if (item.options) return { ...item, options: [...item.options, option] };
  const { activityId, title, booked } = item;
  return {
    ...item,
    kind: "visit",
    options: activityId ? [{ id: activityId, title }, option] : [option],
    primaryOptionId: null,
    booked: booked && !!activityId,
    bookedActivityId: booked ? activityId : undefined,
    time: item.time ?? "09:00",
    endTime: item.time ? item.endTime : "10:00",
  };
}

export const chooseOption = (item: ItemDraft, option?: ActivityId): ItemDraft => ({
  ...item,
  primaryOptionId: option ?? null,
});

export function dropOption(trip: Trip, item: ItemDraft, option: ActivityId): ItemDraft {
  const options = sure(item.options).filter((o) => o.id !== option);
  const [last] = options;
  const next: ItemDraft =
    item.bookedActivityId === option
      ? {
          ...item,
          booked: false,
          bookedActivityId: undefined,
          bookingReference: undefined,
          ticketTime: undefined,
          ticketZoneChosen: undefined,
          useTicketTime: false,
        }
      : item;
  if (options.length > 1)
    return {
      ...next,
      options,
      primaryOptionId: item.primaryOptionId === option ? null : item.primaryOptionId,
      optionBookings: next.optionBookings?.filter((b) => b.activityId !== option),
    };
  const single = last ? bookingFor(next, last.id) : next;
  const saved = trip.activities.find((a) => a.id === last?.id);
  return {
    ...single,
    title: last?.title ?? item.title,
    activityId: saved?.id,
    category: saved?.kind ?? item.category,
    subcategory: saved?.subcategory,
    booked: !!last && single.bookedActivityId === last.id,
    bookedActivityId: undefined,
    options: undefined,
    primaryOptionId: undefined,
    optionBookings: undefined,
  };
}
