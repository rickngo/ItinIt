import { type HotelStay, type StayOption, stayOptions } from "../model";

type Booking = HotelStay["bookings"][number];
export type HotelChange = Partial<Omit<StayOption, "activityId">> & {
  booking?: Booking | null;
};

export function changeHotel(stay: HotelStay, hotel: string, { booking, ...changes }: HotelChange): HotelStay {
  return {
    ...stay,
    options: stayOptions(stay).map((o) => (o.activityId === hotel ? { ...o, ...changes } : o)),
    bookings:
      booking === undefined
        ? stay.bookings
        : [...stay.bookings.filter((b) => b.activityId !== hotel), ...(booking ? [booking] : [])],
  };
}

export function compareWith(stay: HotelStay, hotel: string): HotelStay {
  return { ...stay, options: [...stayOptions(stay), { activityId: hotel }] };
}

export function chooseHotel(stay: HotelStay, hotel?: string): HotelStay {
  return {
    ...stay,
    activityId: hotel ?? stayOptions(stay)[0]!.activityId,
    comparing: hotel ? undefined : true,
  };
}

export function dropHotel(stay: HotelStay, hotel: string): HotelStay {
  const options = stayOptions(stay).filter((o) => o.activityId !== hotel);
  const chosen = !stay.comparing && stay.activityId !== hotel ? stay.activityId : undefined;
  return chooseHotel(
    { ...stay, options, bookings: stay.bookings.filter((b) => b.activityId !== hotel) },
    options.length === 1 ? options[0]!.activityId : chosen,
  );
}
