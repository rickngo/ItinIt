import { findPlace, GoogleLimit } from "@/lib/map/google";
import { allowed } from "@/lib/map/askGoogle";
import { keepPositions } from "@/lib/map/positions";
import { placeAsked } from "@/lib/map/schema";
import { answeringMap } from "../answer";

export const POST = answeringMap(placeAsked, async (db, { trip, placeId, session }) => {
  if (!(await allowed(db, trip, "place"))) throw new GoogleLimit();
  const { spot, types: _, ...place } = await findPlace(placeId, session);
  await keepPositions(db, trip, [{ key: placeId, spot }]);
  return place;
});
