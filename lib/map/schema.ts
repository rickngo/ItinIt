import { z } from "zod";
import { idKinds } from "../model";

const words = z.string().trim().min(1).max(300);
const placeId = z.string().trim().min(1).max(500);
const session = z.uuid();

export const position = z.object({ latitude: z.number(), longitude: z.number() });
export type Position = z.infer<typeof position>;

const wanted = z.union([z.object({ placeId }), z.object({ words })]);
export type Wanted = z.infer<typeof wanted>;

export const suggestionsAsked = z.object({ trip: idKinds.trip, near: z.string().max(300), words, session });
export const placeAsked = z.object({ trip: idKinds.trip, placeId, session });
export const positionsAsked = z.object({ trip: idKinds.trip, wanted: z.array(wanted).max(1000) });

const suggestion = z.object({ placeId: z.string(), name: z.string(), area: z.string() });
export type MapSuggestion = z.infer<typeof suggestion>;
export const suggestionsFound = z.array(suggestion);

export const placeFound = z.object({ address: z.string(), region: z.string(), subRegion: z.string() });
export type MapPlace = z.infer<typeof placeFound>;

export const positionsFound = z.object({
  positions: z.array(position.nullable()),
  limited: z.boolean(),
});
export type PositionsFound = z.infer<typeof positionsFound>;
