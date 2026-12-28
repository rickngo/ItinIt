import { type HotelStay, type StayOption } from "../model";

type Booking = HotelStay["bookings"][number];
export type HotelChange = Partial<Omit<StayOption, "activityId">> & {
  booking?: Booking | null;
};

export function changeHotel(stay: HotelStay, hotel: string, { booking, ...changes }: HotelChange): HotelStay {
  return {
    ...stay,
    options: stay.options.map((o) => (o.activityId === hotel ? { ...o, ...changes } : o)),
    bookings:
      booking === undefined
        ? stay.bookings
        : [...stay.bookings.filter((b) => b.activityId !== hotel), ...(booking ? [booking] : [])],
  };
}

export function compareWith(stay: HotelStay, hotel: string): HotelStay {
  return { ...stay, options: [...stay.options, { activityId: hotel }] };
}

export function chooseHotel(stay: HotelStay, hotel?: string): HotelStay {
  return { ...stay, primaryActivityId: hotel ?? null };
}

export function dropHotel(stay: HotelStay, hotel: string): HotelStay {
  const options = stay.options.filter((o) => o.activityId !== hotel);
  return chooseHotel(
    { ...stay, options, bookings: stay.bookings.filter((b) => b.activityId !== hotel) },
    options.length === 1
      ? options[0]!.activityId
      : stay.primaryActivityId === hotel
        ? undefined
        : (stay.primaryActivityId ?? undefined),
  );
}
