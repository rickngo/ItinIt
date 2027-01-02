import { GoogleLimit, suggestPlaces } from "@/lib/map/google";
import { allowed } from "@/lib/map/askGoogle";
import { findPositions } from "@/lib/map/positions";
import { suggestionsAsked } from "@/lib/map/schema";
import { centerOf } from "@/lib/model";
import { answeringMap } from "../answer";

export const POST = answeringMap(suggestionsAsked, async (db, { trip, near, words, session }) => {
  if (!(await allowed(db, trip, "suggestions"))) throw new GoogleLimit();
  const around = near.trim() ? await findPositions(db, trip, [{ words: near.trim() }]) : undefined;
  const center = around?.positions[0];
  return suggestPlaces(words, session, center && centerOf(center));
});
