import { addDays, type HotelStay, type Trip } from "@/lib/model";
import { latestCheckOut } from "./checkDates";

export function StayDates({
  trip,
  stay,
  changeCheckIn,
  changeCheckOut,
  startAtCheckOut,
}: {
  trip: Trip;
  stay: Pick<HotelStay, "checkIn" | "checkOut">;
  changeCheckIn: (day: string) => void;
  changeCheckOut: (day: string) => void;
  startAtCheckOut?: boolean;
}) {
  return (
    <div className="fields">
      <label>
        Check-in
        <input
          type="date"
          data-field="checkIn"
          min={trip.startDate}
          max={trip.endDate}
          value={stay.checkIn}
          onChange={(event) => changeCheckIn(event.target.value)}
        />
      </label>
      <label>
        Checkout
        <input
          type="date"
          data-field="checkOut"
          data-first={startAtCheckOut || undefined}
          min={stay.checkIn && addDays(stay.checkIn, 1)}
          max={latestCheckOut(trip)}
          value={stay.checkOut}
          onChange={(event) => changeCheckOut(event.target.value)}
        />
      </label>
    </div>
  );
}
