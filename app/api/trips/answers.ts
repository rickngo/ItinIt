import { z } from "zod";
import { decodeTrip, idKinds, TRIP_FORMAT } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { refuse } from "../answering";

export const tripRequest = z.object({
  id: idKinds.trip,
  schemaVersion: z.literal(TRIP_FORMAT),
  revision: z.int(),
});

export const savedTrip = z
  .object({
    trip: z.unknown().transform(decodeTrip),
    revision: z.int(),
    access: z.object({ linkedIds: z.array(idKinds.traveler) }),
  })
  .nullable();

export function damaged(id: string) {
  noteProblem("Trip " + id, "It can’t be read");
  return refuse(422, "This trip is damaged.");
}

export const unavailable = () => refuse(403, "Trip access required.");
