import type { SupabaseClient } from "@supabase/supabase-js";
import { call } from "@/lib/cloud/call";
import { newRow, travelerAction, type TravelerAction, type Trip } from "@/lib/model";
import { addTravelers, changeOf, deleteTraveler, mergeEdit } from "@/lib/planning";
import { z } from "zod";
import { answering, failed, read, refuse } from "../answering";
import { damaged, savedTrip, tripRequest, unavailable } from "./answers";

const travelerEdit = tripRequest.extend({ change: travelerAction });
type Edit = z.infer<typeof travelerEdit>;
type RosterAction = Extract<TravelerAction, { action: "create" | "delete" }>;
type SavedTrip = NonNullable<z.infer<typeof savedTrip>>;

const conflict = () =>
  refuse(409, "The trip or traveler link changed. Review the latest travelers before trying again.");

function newRoster({ trip, access }: SavedTrip, change: RosterAction) {
  if (change.action === "delete")
    return {
      traveler: change.id,
      next: deleteTraveler(trip, change.id, change.confirmBookings, access.linkedIds),
    };
  const guest = { ...newRow(trip), name: change.name };
  return { traveler: guest.id, next: mergeEdit(trip, addTravelers(trip, [guest]), trip) };
}

async function changeRoster(db: SupabaseClient, { id, revision }: Edit, change: RosterAction) {
  const found = await call(db, "itinit_load_trip", { p_id: id });
  if (found.error) return failed(found, 502);
  const row = read(savedTrip, found.data);
  if (row === undefined) return damaged(id);
  if (!row) return unavailable();
  if (row.revision !== revision) return conflict();
  if (change.action === "delete" && row.access.linkedIds.includes(change.id))
    return refuse(400, "Unlink this traveler first.");
  let roster: { traveler: string; next: Trip };
  try {
    roster = newRoster(row, change);
  } catch (e) {
    return refuse(400, e instanceof Error ? e.message : "Check the traveler details.");
  }
  return call(db, "itinit_change_traveler", {
    p_id: id,
    p_revision: revision,
    p_action: change.action,
    p_traveler: roster.traveler,
    p_change: changeOf({ base: row.trip, next: roster.next }),
    p_confirm_bookings: change.action === "delete" && change.confirmBookings,
  });
}

function changeLinks(
  db: SupabaseClient,
  { id, revision }: Edit,
  change: Exclude<TravelerAction, RosterAction>,
) {
  const about = { p_id: id, p_revision: revision };
  if (change.action === "assign")
    return call(db, "itinit_assign_traveler", {
      ...about,
      p_traveler: change.id,
      p_account: change.account,
    });
  return call(db, "itinit_change_traveler", {
    ...about,
    p_action: change.action,
    p_traveler: "id" in change ? change.id : null,
    p_from: change.action === "switch" ? change.from : null,
  });
}

export const PATCH = answering(travelerEdit, "Check the traveler request.", async (db, input) => {
  const { change } = input;
  const saved =
    change.action === "create" || change.action === "delete"
      ? await changeRoster(db, input, change)
      : await changeLinks(db, input, change);
  if (saved instanceof Response) return saved;
  if (!saved.error) return Response.json(saved.data);
  return saved.error.code === "40001" ? conflict() : failed(saved, 400);
});
