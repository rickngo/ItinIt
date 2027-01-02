import { GoogleLimit, suggestPlaces } from "@/lib/map/google";
import { allowed, findPositions } from "@/lib/map/positions";
import { suggestionsAsked } from "@/lib/map/schema";
import { answering } from "../answer";

export const POST = answering(suggestionsAsked, async (db, { trip, near, words, session }) => {
  const around = near.trim() ? await findPositions(db, trip, [{ words: near.trim() }]) : undefined;
  if (!(await allowed(db, "suggestions"))) throw new GoogleLimit();
  return suggestPlaces(words, session, around?.positions[0]);
});
