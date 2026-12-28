import { BedDouble } from "lucide-react";
import type { Trip } from "@/lib/model";
import { TypePicker } from "../../library/TypePicker";
import { moveCheckIn } from "../../stays/checkDates";
import { StayDates } from "../../stays/StayDates";
import { NameField } from "../NameField";
import { savedHotel, stayType } from "./addFound";
import type { StayFields } from "./found";

export function FixStay({
  trip,
  stay,
  change,
}: {
  trip: Trip;
  stay: StayFields;
  change: (changes: Partial<StayFields>) => void;
}) {
  const saved = savedHotel(trip, stay.name);
  return (
    <>
      <NameField
        icon={BedDouble}
        placeholder="Hotel or place to stay"
        value={stay.name}
        change={(name) => change({ name })}
      />
      <div className="form add-fields">
        <StayDates
          trip={trip}
          stay={stay}
          changeCheckIn={(day) => change(moveCheckIn(stay, day))}
          changeCheckOut={(checkOut) => change({ checkOut })}
        />
        <TypePicker
          among={["hotel"]}
          chosen={{ category: "hotel", subcategory: saved ? (saved.subcategory ?? "") : stayType(stay) }}
          pick={({ subcategory }) => change({ type: subcategory })}
          disabled={!!saved}
        />
        <label>
          Confirmation number
          <input
            autoComplete="off"
            value={stay.reference}
            onChange={(event) => change({ reference: event.target.value })}
          />
        </label>
      </div>
    </>
  );
}
