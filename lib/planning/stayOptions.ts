import { type Stay, type StayOption } from "../model";
import { firstOf } from "../sure";

type Booking = Stay["bookings"][number];
export type PlaceToStayChange = Partial<Omit<StayOption, "activityId">> & {
  booking?: Booking | null;
};

export function changePlaceToStay(
  stay: Stay,
  placeToStay: string,
  { booking, ...changes }: PlaceToStayChange,
): Stay {
  return {
    ...stay,
    options: stay.options.map((o) => (o.activityId === placeToStay ? { ...o, ...changes } : o)),
    bookings:
      booking === undefined
        ? stay.bookings
        : [...stay.bookings.filter((b) => b.activityId !== placeToStay), ...(booking ? [booking] : [])],
  };
}

export function compareWith(stay: Stay, placeToStay: string, quote?: StayOption["quote"]): Stay {
  return { ...stay, options: [...stay.options, { activityId: placeToStay, ...(quote && { quote }) }] };
}

export function choosePlaceToStay(stay: Stay, placeToStay?: string): Stay {
  return { ...stay, primaryActivityId: placeToStay ?? null };
}

export function dropPlaceToStay(stay: Stay, placeToStay: string): Stay {
  const options = stay.options.filter((o) => o.activityId !== placeToStay);
  return choosePlaceToStay(
    { ...stay, options, bookings: stay.bookings.filter((b) => b.activityId !== placeToStay) },
    options.length === 1
      ? firstOf(options).activityId
      : stay.primaryActivityId === placeToStay
        ? undefined
        : (stay.primaryActivityId ?? undefined),
  );
}
