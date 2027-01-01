import { z } from "zod";
import { call } from "@/lib/cloud/call";
import {
  type TravelerId,
  newRow,
  travelerAction,
  type TravelerAction,
  type Trip,
  idKinds,
} from "@/lib/model";
import { addTravelers, changeOf, deleteTraveler, mergeEdit } from "@/lib/planning";
import { damaged, failed, open, read, refuse, savedTrip, unavailable } from "./answers";

const travelerEdit = z.object({ id: idKinds.trip, revision: z.int(), change: travelerAction });

type Change = { traveler: TravelerId | null; next?: Trip };

function applyChange(current: Trip, change: TravelerAction, linkedIds: TravelerId[]): Change {
  if (change.action === "delete")
    return {
      traveler: change.id,
      next: deleteTraveler(current, change.id, change.confirmBookings, linkedIds),
    };
  if (change.action === "create") {
    const guest = { ...newRow(current), name: change.name };
    return { traveler: guest.id, next: mergeEdit(current, addTravelers(current, [guest]), current) };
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
  const found = await call(db, "itinit_load_trip", { p_id: id });
  if (found.error) return failed(found, 502);
  const row = read(savedTrip, found.data);
  if (row === undefined) return damaged(id);
  if (!row) return unavailable();
  if (row.revision !== revision) return conflict();
  const { linkedIds } = row.access;
  if (change.action === "delete" && linkedIds.includes(change.id))
    return refuse(403, "Unlink this traveler first.");
  let applied: Change;
  try {
    applied = applyChange(row.trip, change, linkedIds);
  } catch (e) {
    return refuse(400, e instanceof Error ? e.message : "Check the traveler details.");
  }
  const { traveler, next } = applied;
  const saved =
    change.action === "assign"
      ? await call(db, "itinit_assign_traveler", {
          p_id: id,
          p_revision: revision,
          p_traveler: change.id,
          p_account: change.account,
        })
      : await call(db, "itinit_change_traveler", {
          p_id: id,
          p_revision: revision,
          p_action: change.action,
          p_traveler: traveler,
          p_from: change.action === "switch" ? change.from : null,
          p_change: next && changeOf({ base: row.trip, next }),
          p_confirm_bookings: change.action === "delete" && change.confirmBookings,
        });
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? conflict() : failed(saved, 400);
}
