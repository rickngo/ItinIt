import { z } from "zod";
import { idKinds, spot } from "../model";

const words = z.string().trim().min(1).max(300);
const placeId = z.string().trim().min(1).max(500);
const session = z.uuid();
export const placesAtOnce = 25;

const wanted = z.union([z.object({ placeId }), z.object({ words }), z.object({ area: words })]);
export const mapLimitReached = "The map’s limit is reached for now. Try again tomorrow.";

export type Wanted = z.infer<typeof wanted>;
export type Sought = Exclude<Wanted, { placeId: string }>;

export const suggestionsAsked = z.object({ trip: idKinds.trip, near: z.string().max(300), words, session });
export const placeAsked = z.object({ trip: idKinds.trip, placeId, session });
export const placesAsked = z.object({
  trip: idKinds.trip,
  placeIds: z.array(placeId).min(1).max(placesAtOnce),
});
export const positionsAsked = z.object({ trip: idKinds.trip, wanted: z.array(wanted).max(1000) });

const suggestion = z.object({ placeId: z.string(), name: z.string(), area: z.string() });
export type MapSuggestion = z.infer<typeof suggestion>;
export const suggestionsFound = z.array(suggestion);

export const placeFound = z.object({ address: z.string(), region: z.string(), subRegion: z.string() });
export type MapPlace = z.infer<typeof placeFound>;

const placeDetails = placeFound.extend({ types: z.array(z.string()) });
export type PlaceDetails = z.infer<typeof placeDetails>;
export const placesFound = z.object({
  places: z.array(z.object({ placeId: z.string(), details: placeDetails })),
  limited: z.boolean(),
});
export type PlacesFound = z.infer<typeof placesFound>;

export const positionsFound = z.object({
  positions: z.array(spot.nullable()),
  limited: z.boolean(),
  failed: z.literal(true).optional(),
});
export type PositionsFound = z.infer<typeof positionsFound>;
