import { airportWithCode, findAirports } from "./findAirports";
import type { Place, PlaceKind } from "./model";
import { findPlaces } from "./places";
import { LIMIT } from "./ranked";

const finders: Record<PlaceKind, (query: string) => Place[] | Promise<Place[]>> = {
  town: findPlaces,
  airport: findAirports,
  stop: async (query) => {
    const towns = await findPlaces(query);
    const airport = airportWithCode(query);
    return airport ? [airport, ...towns.slice(0, LIMIT - 1)] : towns;
  },
};

export const isPlaceKind = (kind: string): kind is PlaceKind => Object.hasOwn(finders, kind);

export const suggestedPlaces = async (query: string, kind: PlaceKind) => finders[kind](query);
