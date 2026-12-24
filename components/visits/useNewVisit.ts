import {
  type ItemDraft,
  libraryItem,
  newRow,
  savedActivities,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import type { ActivityDetails } from "../library/activityDetails";
import { itemValues, valuesToItem } from "../library/useActivityEdits";
import { blankItem } from "../ui/items";
import { named, usualQuickItems } from "./quickItems";

type Revise = (change: (draft: ItemDraft) => ItemDraft) => void;

/** The saved activity that something new is a visit to, or a new one that its name will make. */
export function useNewVisit(trip: Trip, draft: ItemDraft, revise: Revise) {
  const saved = savedActivities(trip).filter((a) => a.kind === "activity" || a.kind === "food");
  const quick = !!draft.itineraryOnly;
  const query = draft.title.trim().toLowerCase();
  // The name of a quick item is only its own.
  const called = quick ? [] : saved.filter((a) => a.name.toLowerCase() === query);
  const placed = new Set([
    ...trip.dayIdeas.map((idea) => idea.activityId),
    ...trip.visits.flatMap((visit) =>
      visit.plan.kind === "activity" ? [visit.plan.activityId] : visit.plan.candidateActivityIds,
    ),
  ]);
  const matches =
    !query || draft.activityId || draft.options
      ? []
      : saved
          .filter((a) => a.name.toLowerCase().includes(query))
          .sort((a, b) => Number(placed.has(a.id)) - Number(placed.has(b.id)))
          .slice(0, 5);

  /** The draft as a visit to this activity. The day, time and booking stay. */
  const visitTo = (item: ItemDraft, activity: SavedActivity): ItemDraft => ({
    ...item,
    ...valuesToItem(itemValues(libraryItem(trip, activity))),
    activityId: activity.id,
  });
  /** A name that belongs to one saved activity means that activity, however it was entered. */
  const settle = (item: ItemDraft) =>
    !item.activityId && !item.options && called.length === 1 ? visitTo(item, called[0]!) : item;

  /** What is entered about an activity that doesn't exist yet stays in the draft. */
  const details: ActivityDetails = {
    trip,
    activity: {
      ...newRow(trip, draft.id),
      name: draft.title,
      regionId: null,
      kind: draft.category === "food" ? "food" : "activity",
    },
    values: itemValues(draft),
    keepsMistakes: false,
    change: (changes) =>
      revise((item) => ({ ...item, ...valuesToItem({ ...itemValues(item), ...changes }) })),
  };
  if (quick)
    return {
      matches: usualQuickItems
        .filter(({ name }) => name.toLowerCase().includes(query) && name.toLowerCase() !== query)
        .map(({ name, minutes }) => ({ id: name, text: name, note: minutes + " min" })),
      unclear: false,
      settle,
      pick: (name: string) => revise((item) => named(item, name)),
      rename: (name: string) => revise((item) => named(item, name)),
    };
  return {
    matches: matches.map((a) => ({
      id: a.id,
      text: [a.name, called.length > 1 && (a.address || a.subRegion)].filter(Boolean).join(" · "),
    })),
    /** Several saved activities have this name, and one has to be chosen. */
    unclear: !draft.activityId && !draft.options && called.length > 1,
    details,
    settle,
    pick: (id: string) =>
      revise((item) =>
        visitTo(
          item,
          saved.find((a) => a.id === id)!,
        ),
      ),
    rename: (title: string) =>
      revise((item) =>
        item.activityId
          ? {
              ...item,
              ...valuesToItem(itemValues(blankItem(null, null, "activity"))),
              activityId: undefined,
              title,
            }
          : { ...item, title },
      ),
  };
}
