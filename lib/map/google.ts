import { z } from "zod";
import { limitedFetch } from "../cloud/limitedFetch";
import { mapKey } from "./key";
import { type MapPlace, type MapSuggestion, type Position, position } from "./schema";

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
const details = z.object({
  formattedAddress: z.string().default(""),
  location: position.optional(),
  addressComponents: z.array(component).default([]),
});
const located = details.pick({ location: true });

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

export async function findPlace(
  placeId: string,
  sessionToken: string,
): Promise<MapPlace & { position: Position | null }> {
  const found = await request(
    "places/" + encodeURIComponent(placeId) + "?languageCode=en&sessionToken=" + sessionToken,
    details,
    "formattedAddress,location,addressComponents",
  );
  return {
    address: found.formattedAddress,
    region: firstNamed(found.addressComponents, regionTypes),
    subRegion: firstNamed(found.addressComponents, subRegionTypes),
    position: found.location ?? null,
  };
}

export async function locate(placeId: string): Promise<Position | null> {
  const { location } = await request("places/" + encodeURIComponent(placeId), located, "location");
  return location ?? null;
}

export async function onlyMatch(textQuery: string): Promise<string | undefined> {
  const { places } = await request("places:searchText", matches, "places.id", { textQuery, pageSize: 2 });
  return places.length === 1 ? places[0]?.id : undefined;
}
