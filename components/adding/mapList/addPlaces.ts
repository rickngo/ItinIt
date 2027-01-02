import type { Trip } from "@/lib/model";
import { applyItem } from "@/lib/planning";
import { blankItem } from "../../ui/items";
import { type FoundPlace, typeOf } from "./mapListImport";

const counted = (count: number, one: string, many: string) =>
  count ? [count + " " + (count === 1 ? one : many)] : [];

export function addPlaces(trip: Trip, places: FoundPlace[]): Trip {
  return places.reduce((next, place) => {
    const { category, subcategory } = typeOf(place);
    return applyItem(next, {
      ...blankItem(null, null, category),
      title: place.name,
      subcategory,
      location: place.details?.address ?? place.address ?? "",
      region: place.details?.region,
      subRegion: place.details?.subRegion,
      placeId: place.placeId,
      activityNotes: place.notes,
    });
  }, trip);
}

export function placesAdded(places: FoundPlace[]) {
  const stays = places.filter((place) => typeOf(place).category === "stay").length;
  return (
    [
      ...counted(places.length - stays, "activity", "activities"),
      ...counted(stays, "place to stay", "places to stay"),
    ].join(" and ") + " added"
  );
}
