import { BedDouble, MapPin } from "lucide-react";
import type { Trip } from "@/lib/model";
import { TypePicker } from "../../library/TypePicker";
import { NameField } from "../NameField";
import { type FoundPlace, typeOf } from "./mapListImport";

export function FixPlace({
  trip,
  place,
  change,
}: {
  trip: Trip;
  place: FoundPlace;
  change: (changes: Partial<FoundPlace>) => void;
}) {
  const type = typeOf(place);
  return (
    <>
      <NameField
        icon={type.category === "stay" ? BedDouble : MapPin}
        placeholder="Name"
        value={place.name}
        change={(name) => change({ name })}
      />
      <p className="chosen-address">{place.details?.address ?? place.address}</p>
      <div className="form add-fields">
        <TypePicker
          trip={trip}
          among={["activity", "food", "stay"]}
          chosen={type}
          change={(type) => change({ type })}
          pick={(type) => change({ type })}
        />
      </div>
    </>
  );
}
