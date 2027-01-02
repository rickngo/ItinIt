import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { type Trip } from "@/lib/model";
import { changeOf, raiseRevisions, salvageTrip } from "@/lib/planning";
import { answering, failed, read, refuse } from "../answering";
import { damaged, tripRequest, unavailable } from "./answers";
import { saveChange } from "./saveTrip";

const damagedPlans = tripRequest.extend({ plans: z.array(z.string()).min(1) });
const refusedChange = z.object({ saved: z.literal(false) });
const savedDocument = z.object({ trip: z.unknown(), revision: z.int() }).nullable();
const changed = () => refuse(409, "The trip changed. Check what is damaged again.");

export const DELETE = answering(damagedPlans, "Check the plans to remove.", async (db, input) => {
  const found = await call(db, "itinit_load_trip", { p_id: input.id });
  if (found.error) return failed(found, 502);
  const row = read(savedDocument, found.data);
  if (row === undefined) return damaged(input.id);
  if (!row) return unavailable();
  const salvaged = salvageTrip(row.trip);
  const broken = new Set(salvaged?.plans.map((plan) => plan.id));
  const seen = new Set(input.plans).symmetricDifference(broken).size === 0;
  if (!salvaged || !seen || row.revision !== input.revision) return changed();
  const base = row.trip as Trip;
  const change = changeOf({ base, next: raiseRevisions(base, salvaged.trip) });
  const saved = await saveChange(db, input.id, row.revision, change, true);
  if (read(refusedChange, saved.data)) return changed();
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? changed() : failed(saved, 400);
});
