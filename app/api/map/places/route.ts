import { findPlaces } from "@/lib/map/listedPlaces";
import { placesAsked } from "@/lib/map/schema";
import { answeringMap } from "../answer";

export const POST = answeringMap(placesAsked, (db, { trip, placeIds }) => findPlaces(db, trip, placeIds));
