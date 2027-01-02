import { findPositions } from "@/lib/map/positions";
import { positionsAsked } from "@/lib/map/schema";
import { answering } from "../answer";

export const POST = answering(positionsAsked, (db, { trip, wanted }) => findPositions(db, trip, wanted));
