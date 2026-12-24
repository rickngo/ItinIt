/** What one person changed, for Undo and Redo. */
import { agendaItems, type Collection, collections, type Trip } from "../model";
import { tripDetailKeys } from "./clocks";
import { EditConflict, mergeEdit } from "./merging";
import { changedRecords, type RecordRow, sameRecord } from "./records";
import { addTravelers } from "./travelers";

// Keep only the writer's intent in history. A successful server response can
// also contain unrelated edits that were never made in this session.
export type PersonalEdit = { before: Trip; after: Trip; label: string };

export function personalEdit(before: Trip, after: Trip, label?: string): PersonalEdit | undefined {
  // Reversing a split created with guests must never delete those profiles.
  if (before.travelers.some((t) => !after.travelers.some((n) => n.id === t.id))) return;
  const guests = after.travelers.filter((n) => !before.travelers.some((t) => t.id === n.id));
  if (guests.length) before = addTravelers(before, guests);
  const keys = collections.filter((k) => changedRecords<RecordRow>(before[k], after[k]).size);
  if (!keys.length && tripDetailKeys.every((k) => before[k] === after[k])) return;
  if (!label) {
    if (keys.includes("splits")) label = "Separate plans";
    else if (keys.includes("journeys")) label = "Transport";
    else if (keys.includes("nightOverrides")) label = "Stay";
    else if (keys.length) {
      const priority: Collection[] = ["visits", "dayIdeas", "stays", "activities", "travelers"];
      const k = priority.find((k) => keys.includes(k));
      if (k) {
        const ids = [...changedRecords<RecordRow>(before[k], after[k])];
        // A parent activity stands for the visits that moved with it.
        const id =
          ids.find((id) => [...after.visits, ...before.visits].some((v) => v.id === id && v.holds)) ?? ids[0];
        for (const trip of [after, before]) {
          label =
            trip.activities.find((a) => a.id === id)?.name ??
            trip.travelers.find((t) => t.id === id)?.name ??
            agendaItems(trip).find((i) => i.id === id)?.title;
          if (label) break;
        }
      }
    }
  }
  return { before, after, label: label || "Trip details" };
}

export function reverseEdit(step: PersonalEdit, current: Trip) {
  if (changedRecords(step.before.travelers, step.after.travelers).size) throw new EditConflict();
  const expected = structuredClone(step.after);
  const target = structuredClone(step.before);
  // A previous personal Undo or Redo can have issued fresh revisions for the
  // exact same values. Match content before adopting the current revision.
  for (const key of collections) {
    const rows = new Map<string, RecordRow>(current[key].map((r) => [r.id, r]));
    const changed = changedRecords<RecordRow>(expected[key], target[key]);
    const previous = new Map<string, RecordRow>(target[key].map((r) => [r.id, r]));
    for (const row of expected[key]) {
      const saved = rows.get(row.id);
      if (saved && sameRecord(row, saved)) row.revision = saved.revision;
      else if (changed.has(row.id)) throw new EditConflict();
      if (!changed.has(row.id)) previous.get(row.id)!.revision = row.revision;
    }
  }
  try {
    return mergeEdit(expected, target, current);
  } catch {
    // Restoring a row can also invalidate a later reference or connection.
    throw new EditConflict();
  }
}
