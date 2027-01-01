import {
  type ItemDraft,
  libraryItem,
  nameKey,
  sameName,
  savedActivities,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { draftDetails } from "../library/activityDetails";
import { itemValues, valuesToItem } from "../library/activityValues";
import { blankItem } from "../ui/items";
import { named, usualQuickItems } from "./quickItems";
import { firstOf, sure } from "@/lib/sure";

type Revise = (change: (draft: ItemDraft) => ItemDraft) => void;

export function useNewVisit(trip: Trip, draft: ItemDraft, revise: Revise) {
  const saved = savedActivities(trip).filter((a) => a.kind === "activity" || a.kind === "food");
  const quick = !!draft.itineraryOnly;
  const query = nameKey(draft.title);
  const called = quick ? [] : saved.filter((a) => sameName(a.name, query));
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

  const visitTo = (item: ItemDraft, activity: SavedActivity): ItemDraft => ({
    ...item,
    ...valuesToItem(itemValues(libraryItem(trip, activity))),
    activityId: activity.id,
  });
  const settle = (item: ItemDraft) =>
    !item.activityId && !item.options && called.length === 1 ? visitTo(item, firstOf(called)) : item;

  if (quick)
    return {
      matches: usualQuickItems
        .filter(({ name }) => name.toLowerCase().includes(query) && !sameName(name, query))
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
    unclear: !draft.activityId && !draft.options && called.length > 1,
    details: draftDetails(trip, draft, revise),
    settle,
    pick: (id: string) => revise((item) => visitTo(item, sure(saved.find((a) => a.id === id)))),
    rename: (title: string) =>
      revise((item) =>
        item.activityId
          ? {
              ...item,
              ...valuesToItem(itemValues(blankItem(null, null, "activity"))),
              activityId: undefined,
              typed: undefined,
              title,
            }
          : { ...item, title },
      ),
  };
}
