import { findPlaces } from "@/lib/map/listedPlaces";
import { placesAsked } from "@/lib/map/schema";
import { answering } from "../answer";

export const POST = answering(placesAsked, (db, { trip, placeIds }) => findPlaces(db, trip, placeIds));
