import { z } from "zod";
import { limitedFetch } from "../cloud/limitedFetch";
import { mapKey } from "./key";
import { type Position, position, type Spot, spot, isArea, pinAt } from "../model";
import type { MapSuggestion, PlaceDetails, Wanted } from "./schema";

const host = "https://places.googleapis.com/v1/";
const ask = limitedFetch(8_000);
const nearby = 50_000;

export class GoogleLimit extends Error {}

const text = z.object({ text: z.string() });
const predictions = z.object({
  suggestions: z
    .array(
      z.object({
        placePrediction: z
          .object({
            placeId: z.string(),
            structuredFormat: z.object({ mainText: text, secondaryText: text.optional() }),
          })
          .optional(),
      }),
    )
    .default([]),
});
const matches = z.object({ places: z.array(z.object({ id: z.string() })).default([]) });
const component = z.object({ longText: z.string(), types: z.array(z.string()).default([]) });
type Component = z.infer<typeof component>;
const located = z.object({
  location: position.optional(),
  viewport: z.object({ low: position, high: position }).optional(),
  types: z.array(z.string()).default([]),
});
type Found = z.infer<typeof located>;
const details = located.extend({
  formattedAddress: z.string().default(""),
  addressComponents: z.array(component).default([]),
});

async function request<T>(path: string, answer: z.ZodType<T>, fields: string, body?: object): Promise<T> {
  const response = await ask(host + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_SERVER_KEY || mapKey,
      "X-Goog-FieldMask": fields,
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
  });
  if (response.status === 429) throw new GoogleLimit("Google's limit for today is reached.");
  if (!response.ok) throw new Error("Google answered " + response.status + ": " + (await response.text()));
  return answer.parse(await response.json());
}

const around = (center?: Position | null) =>
  center ? { locationBias: { circle: { center, radius: nearby } } } : {};

export async function suggestPlaces(
  input: string,
  sessionToken: string,
  center?: Position | null,
): Promise<MapSuggestion[]> {
  const { suggestions } = await request(
    "places:autocomplete",
    predictions,
    "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat",
    { input, sessionToken, languageCode: "en", ...around(center) },
  );
  return suggestions.flatMap(({ placePrediction: found }) =>
    found
      ? {
          placeId: found.placeId,
          name: found.structuredFormat.mainText.text,
          area: found.structuredFormat.secondaryText?.text ?? "",
        }
      : [],
  );
}

const regionTypes = ["locality", "postal_town", "administrative_area_level_2", "administrative_area_level_1"];
const subRegionTypes = ["neighborhood", "sublocality_level_1", "sublocality"];
const firstNamed = (components: Component[], types: string[]) =>
  types.flatMap((type) => components.find((part) => part.types.includes(type))?.longText ?? [])[0] ?? "";

const areaTypes = ["political", "colloquial_area", "neighborhood", "locality"];

function spotOf({ location, viewport, types }: Found): Spot | null {
  if (viewport && types.some((type) => areaTypes.includes(type))) {
    const { low, high } = viewport;
    const area = spot.safeParse({
      south: low.latitude,
      west: low.longitude,
      north: high.latitude,
      east: high.longitude,
    });
    if (area.success) return area.data;
  }
  return location ? pinAt(location) : null;
}

export async function findPlace(
  placeId: string,
  sessionToken?: string,
): Promise<PlaceDetails & { spot: Spot | null }> {
  const session = sessionToken ? "&sessionToken=" + sessionToken : "";
  const found = await request(
    "places/" + encodeURIComponent(placeId) + "?languageCode=en" + session,
    details,
    "formattedAddress,location,viewport,types,addressComponents",
  );
  return {
    address: found.formattedAddress,
    region: firstNamed(found.addressComponents, regionTypes),
    subRegion: firstNamed(found.addressComponents, subRegionTypes),
    types: found.types,
    spot: spotOf(found),
  };
}

const locate = async (placeId: string) =>
  spotOf(await request("places/" + encodeURIComponent(placeId), located, "location,viewport,types"));

const search = async (textQuery: string, pageSize: number) =>
  (await request("places:searchText", matches, "places.id", { textQuery, pageSize })).places;

export async function findSpot(wanted: Wanted): Promise<Spot | null> {
  if ("placeId" in wanted) return locate(wanted.placeId);
  if ("words" in wanted) {
    const [only, another] = await search(wanted.words, 2);
    return only && !another ? locate(only.id) : null;
  }
  const [first] = await search(wanted.area, 1);
  const found = first ? await locate(first.id) : null;
  return found && isArea(found) ? found : null;
}
