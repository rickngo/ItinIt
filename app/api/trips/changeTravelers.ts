import { z } from "zod";
import { call } from "@/lib/cloud/call";
import { newRow, travelerAction, type TravelerAction, type Trip, TRIP_FORMAT } from "@/lib/model";
import { addTravelers, deleteTraveler, mergeEdit, newsBetween } from "@/lib/planning";
import { damaged, failed, open, read, refuse, savedTrip, unavailable } from "./answers";

const travelerEdit = z.object({ id: z.string(), revision: z.int(), change: travelerAction });

type Change = { traveler: string | null; trip?: Trip };

function applyChange(current: Trip, change: TravelerAction, linkedIds: string[]): Change {
  if (change.action === "delete")
    return {
      traveler: change.id,
      trip: deleteTraveler(current, change.id, change.confirmBookings, linkedIds),
    };
  if (change.action === "create") {
    const guest = { ...newRow(current), name: change.name };
    return { traveler: guest.id, trip: mergeEdit(current, addTravelers(current, [guest]), current) };
  }
  return { traveler: "id" in change ? change.id : null };
}

export async function PATCH(request: Request) {
  const db = open(request);
  if (db instanceof Response) return db;
  const input = read(travelerEdit, await request.json().catch(() => null));
  if (!input) return refuse(400, "Check the traveler request.");
  const { id, revision, change } = input;
  const conflict = () =>
    refuse(409, "The trip or traveler link changed. Review the latest travelers before trying again.");
  const found = await call(db, "itinit_load_trip", { p_id: id, p_format: TRIP_FORMAT });
  if (found.error) return failed(found, 502);
  const row = read(savedTrip, found.data);
  if (row === undefined) return damaged(id);
  if (!row) return unavailable();
  if (row.revision !== revision) return conflict();
  const { linkedIds } = row.access;
  if (change.action === "delete" && linkedIds.includes(change.id))
    return refuse(403, "Unlink this traveler first.");
  let next: Change;
  try {
    next = applyChange(row.trip, change, linkedIds);
  } catch (e) {
    return refuse(400, e instanceof Error ? e.message : "Check the traveler details.");
  }
  const saved =
    change.action === "assign"
      ? await call(db, "itinit_assign_traveler", {
          p_format: TRIP_FORMAT,
          p_id: id,
          p_revision: revision,
          p_traveler: change.id,
          p_account: change.account,
        })
      : await call(db, "itinit_change_traveler", {
          p_format: TRIP_FORMAT,
          p_id: id,
          p_revision: revision,
          p_action: change.action,
          p_traveler: next.traveler,
          p_from: change.action === "switch" ? change.from : null,
          p_trip: next.trip ?? null,
          p_confirm_bookings: change.action === "delete" && change.confirmBookings,
        });
  if (saved.error) return saved.error.code === "40001" ? conflict() : failed(saved, 400);
  const after = read(savedTrip, saved.data);
  if (!after) return damaged(id);
  const news = { since: revision, ...newsBetween(row.trip, after.trip) };
  return Response.json({ ...Object(saved.data), trip: undefined, ...news });
}
