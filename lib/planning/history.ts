import { planName, type RecordKind, recordKinds, type Trip, type RecordRow } from "../model";
import { tripDetailKeys } from "./clocks";
import { EditConflict, mergeEdit } from "./merging";
import { changedRecords, sameRecord } from "./records";
import { addTravelers } from "./travelers";
import { sure } from "../sure";

export type PersonalEdit = { before: Trip; after: Trip; label: string };

/** The name of what changed, for Undo. */
function editLabel(before: Trip, after: Trip, keys: RecordKind[]) {
  if (keys.includes("separatePlans")) return "Separate plans";
  if (keys.includes("transport")) return "Transport";
  if (keys.includes("nightOverrides")) return "Stay";
  const named: RecordKind[] = ["visits", "dayIdeas", "stays", "activities", "travelers"];
  const key = named.find((k) => keys.includes(k));
  if (!key) return;
  const changed = [...changedRecords<RecordRow>(before[key], after[key])];
  const parents = new Set<string>(
    [...after.visits, ...before.visits].filter((v) => v.holds).map((v) => v.id),
  );
  const id = changed.find((row) => parents.has(row)) ?? changed[0];
  const nameIn = (trip: Trip) =>
    id && ([...trip.activities, ...trip.travelers].find((row) => row.id === id)?.name ?? planName(trip, id));
  return nameIn(after) || nameIn(before);
}

export function personalEdit(before: Trip, after: Trip, label?: string): PersonalEdit | undefined {
  if (before.travelers.some((t) => !after.travelers.some((n) => n.id === t.id))) return;
  const guests = after.travelers.filter((n) => !before.travelers.some((t) => t.id === n.id));
  if (guests.length) before = addTravelers(before, guests);
  const keys = recordKinds.filter((k) => changedRecords<RecordRow>(before[k], after[k]).size);
  if (!keys.length && tripDetailKeys.every((k) => before[k] === after[k])) return;
  return { before, after, label: label || editLabel(before, after, keys) || "Trip details" };
}

export function reverseEdit(step: PersonalEdit, current: Trip) {
  if (changedRecords(step.before.travelers, step.after.travelers).size) throw new EditConflict();
  const expected = structuredClone(step.after);
  const target = structuredClone(step.before);
  for (const key of recordKinds) {
    const rows = new Map<string, RecordRow>(current[key].map((r) => [r.id, r]));
    const changed = changedRecords<RecordRow>(expected[key], target[key]);
    const previous = new Map<string, RecordRow>(target[key].map((r) => [r.id, r]));
    for (const row of expected[key]) {
      const saved = rows.get(row.id);
      if (saved && sameRecord(row, saved)) row.revision = saved.revision;
      else if (changed.has(row.id)) throw new EditConflict();
      if (!changed.has(row.id)) sure(previous.get(row.id)).revision = row.revision;
    }
  }
  try {
    return mergeEdit(expected, target, current);
  } catch {
    throw new EditConflict();
  }
}
