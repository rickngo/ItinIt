import type { ListedPlace, MapList } from "@/lib/mapLists/readLists";
import { typeOfPlace } from "@/lib/mapLists/placeType";
import type { PlaceDetails } from "@/lib/map/schema";
import { sameName, savedActivities, type Trip } from "@/lib/model";
import type { ActivityType } from "@/lib/suggestedType";

export type FoundPlace = ListedPlace & { picked?: boolean; type?: ActivityType; details?: PlaceDetails };

export type PlaceLookup = {
  find: (ids: string[]) => Promise<void>;
  stop: () => string[];
};

export type MapListImport = {
  step: "file" | "lists" | "places" | "fix";
  lists: { name: string; places: FoundPlace[] }[];
  list: number;
  opened?: string;
  finding: string[];
  lookup?: PlaceLookup;
  trouble?: "limit" | "failed";
};

export const emptyImport: MapListImport = { step: "file", lists: [], list: 0, finding: [] };

export const withLists = ({ finding }: MapListImport, lists: MapList[]): MapListImport => ({
  ...emptyImport,
  lists,
  finding,
  step: "lists",
});

export const without = (ids: string[], gone: string[]) => ids.filter((id) => !gone.includes(id));

export const placesOf = ({ lists, list }: MapListImport) => lists[list]?.places ?? [];

export const withPlaces = (now: MapListImport, change: (place: FoundPlace) => FoundPlace): MapListImport => ({
  ...now,
  lists: now.lists.map((list) => ({ ...list, places: list.places.map(change) })),
});

export const afterAdding = (now: MapListImport): MapListImport => ({
  ...withPlaces(now, (place) => ({ ...place, picked: undefined })),
  step: "lists",
  opened: undefined,
});

export const inTrip = (trip: Trip, place: ListedPlace) =>
  savedActivities(trip).some((saved) =>
    saved.placeId && place.placeId ? saved.placeId === place.placeId : sameName(saved.name, place.name),
  );

export const isPicked = (trip: Trip, place: FoundPlace) => place.picked ?? !inTrip(trip, place);

export const typeOf = ({ name, type, details }: FoundPlace) => type ?? typeOfPlace(name, details?.types);
