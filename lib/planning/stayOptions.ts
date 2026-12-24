/** The hotels of one stay: the one it is planned at, and those it is weighed against. */
import { type HotelStay, type StayOption, stayOptions } from "../model";

type Booking = HotelStay["bookings"][number];
export type HotelChange = Partial<Omit<StayOption, "activityId">> & {
  /** Null takes the confirmation away. */
  booking?: Booking | null;
};

/** Changes what is known about this stay at one of its hotels. */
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

/** Adds a hotel to compare with. The one that was planned stays chosen. */
export function compareWith(stay: HotelStay, hotel: string): HotelStay {
  return { ...stay, options: [...stayOptions(stay), { activityId: hotel }] };
}

/** Plans the stay at one of its hotels and keeps the others as backups. Nothing leaves it undecided. */
export function chooseHotel(stay: HotelStay, hotel?: string): HotelStay {
  return {
    ...stay,
    activityId: hotel ?? stayOptions(stay)[0]!.activityId,
    comparing: hotel ? undefined : true,
  };
}

/** Stops comparing one hotel. The last one left is where the stay is planned. */
export function dropHotel(stay: HotelStay, hotel: string): HotelStay {
  const options = stayOptions(stay).filter((o) => o.activityId !== hotel);
  const chosen = !stay.comparing && stay.activityId !== hotel ? stay.activityId : undefined;
  return chooseHotel(
    { ...stay, options, bookings: stay.bookings.filter((b) => b.activityId !== hotel) },
    options.length === 1 ? options[0]!.activityId : chosen,
  );
}
