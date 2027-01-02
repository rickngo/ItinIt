import { findPositions } from "@/lib/map/positions";
import { positionsAsked } from "@/lib/map/schema";
import { answeringMap } from "../answer";

export const POST = answeringMap(positionsAsked, (db, { trip, wanted }) => findPositions(db, trip, wanted));
