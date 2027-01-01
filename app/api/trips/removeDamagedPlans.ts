import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { type Trip, idKinds } from "@/lib/model";
import { changeOf, salvageTrip } from "@/lib/planning";
import { damaged, failed, open, read, refuse, unavailable } from "./answers";
import { saveChange } from "./saveTrip";

const damagedPlans = z.object({ id: idKinds.trip, revision: z.int(), plans: z.array(z.string()).min(1) });
const refusedChange = z.object({ saved: z.literal(false) });
const savedDocument = z.object({ trip: z.unknown(), revision: z.int() }).nullable();

/** Deletes only the damaged plans that the traveler has seen, never the trip. */
export async function DELETE(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const input = read(damagedPlans, await request.json().catch(() => null));
  if (!input) return refuse(400, "Check the plans to remove.");
  const found = await call(db, "itinit_load_trip", { p_id: input.id });
  if (found.error) return failed(found, 502);
  const row = read(savedDocument, found.data);
  if (row === undefined) return damaged(input.id);
  if (!row) return unavailable();
  const salvaged = salvageTrip(row.trip);
  const changed = () => refuse(409, "The trip changed. Check what is damaged again.");
  const broken = new Set(salvaged?.plans.map((plan) => plan.id));
  const seen = new Set(input.plans).symmetricDifference(broken).size === 0;
  if (!salvaged || !seen || row.revision !== input.revision) return changed();
  const change = changeOf({ base: row.trip as Trip, next: salvaged.trip });
  const saved = await saveChange(db, input.id, row.revision, change, true);
  if (read(refusedChange, saved.data)) return changed();
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? changed() : failed(saved, 400);
}
