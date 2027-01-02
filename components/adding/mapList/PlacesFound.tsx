import type { Trip } from "@/lib/model";
import { categoryNames } from "../../ui/items";
import { FoundRow } from "../FoundRow";
import { type FoundPlace, inTrip, isPicked, type MapListImport, placesOf, typeOf } from "./mapListImport";

function areaOf({ address, details, placeId }: FoundPlace, finding: string[], picked: boolean) {
  if (details) return [details.subRegion, details.region].filter(Boolean).join(", ") || details.address;
  if (address) return address;
  if (placeId && finding.includes(placeId)) return "Finding address…";
  return picked && "No address";
}

export function PlacesFound({
  trip,
  current,
  pick,
  open,
}: {
  trip: Trip;
  current: MapListImport;
  pick: (places: FoundPlace[], picked: boolean) => void;
  open: (place: FoundPlace) => void;
}) {
  const places = placesOf(current);
  const picked = places.filter((place) => isPicked(trip, place));
  const all = picked.length === places.length;
  return (
    <>
      <label className="found-all">
        <input
          type="checkbox"
          aria-label="Choose all"
          checked={all}
          ref={(box) => {
            if (box) box.indeterminate = !all && picked.length > 0;
          }}
          onChange={() => pick(places, !all)}
        />
        <span>{current.lists[current.list]?.name}</span>
      </label>
      <ul className="add-choices found-list" aria-label="Places">
        {places.map((place) => {
          const type = typeOf(place);
          const chosen = picked.includes(place);
          const area = areaOf(place, current.finding, chosen);
          return (
            <FoundRow
              key={place.id}
              name={place.name}
              type={type}
              picked={chosen}
              first={place.id === current.opened}
              pick={(picked) => pick([place], picked)}
              open={() => open(place)}
            >
              <small>{[categoryNames[type.category], area].filter(Boolean).join(" · ")}</small>
              {inTrip(trip, place) && <small>Already in your trip</small>}
            </FoundRow>
          );
        })}
      </ul>
    </>
  );
}
