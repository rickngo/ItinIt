import { addDays, type Stay, type Trip } from "@/lib/model";
import { latestCheckOut } from "./checkDates";
import { DateInput } from "../ui/fields/DateInput";

export function StayDates({
  trip,
  stay,
  changeCheckIn,
  changeCheckOut,
  startAtCheckOut,
}: {
  trip: Trip;
  stay: Pick<Stay, "checkIn" | "checkOut">;
  changeCheckIn: (day: string) => void;
  changeCheckOut: (day: string) => void;
  startAtCheckOut?: boolean;
}) {
  return (
    <div className="fields">
      <label>
        Check-in
        <DateInput
          data-field="checkIn"
          min={trip.startDate}
          max={trip.endDate}
          value={stay.checkIn}
          onChange={changeCheckIn}
        />
      </label>
      <label>
        Checkout
        <DateInput
          data-field="checkOut"
          data-first={startAtCheckOut || undefined}
          min={stay.checkIn && addDays(stay.checkIn, 1)}
          max={latestCheckOut(trip)}
          value={stay.checkOut}
          onChange={changeCheckOut}
        />
      </label>
    </div>
  );
}
