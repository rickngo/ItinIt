import { findPlace, GoogleLimit } from "@/lib/map/google";
import { allowed, keepPositions } from "@/lib/map/positions";
import { placeAsked } from "@/lib/map/schema";
import { answering } from "../answer";

export const POST = answering(placeAsked, async (db, { trip, placeId, session }) => {
  if (!(await allowed(db, "place"))) throw new GoogleLimit();
  const { spot, ...place } = await findPlace(placeId, session);
  await keepPositions(db, trip, [{ key: placeId, spot }]);
  return place;
});
