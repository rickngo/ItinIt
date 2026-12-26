import { type AgendaItem, type SavedActivity, savedActivities, type Trip } from "@/lib/model";

export type ChoiceGroup = { name: string; activities: SavedActivity[] };

export const canPlan = (trip: Trip) =>
  savedActivities(trip).filter((a) => a.kind === "activity" || a.kind === "food");

export const plannedActivities = (trip: Trip) =>
  new Set([
    ...trip.dayIdeas.map((idea) => idea.activityId),
    ...trip.visits.flatMap(({ plan }) =>
      plan.kind === "activity" ? [plan.activityId] : plan.candidateActivityIds,
    ),
  ]);

export function choiceGroups(
  trip: Trip,
  query: string,
  near: (AgendaItem | undefined)[],
  planned: Set<string>,
): ChoiceGroup[] {
  const nearby = near.flatMap((item) => (item && "region" in item && item.region ? [item.region] : []));
  const text = query.trim().toLowerCase();
  const regions = new Map(trip.regions.map((r) => [r.id, r.name]));
  const region = (a: SavedActivity) => regions.get(a.regionId ?? "") ?? "";
  const byRegion = new Map<string, SavedActivity[]>();
  for (const a of canPlan(trip)) {
    if (![a.name, region(a), a.subRegion].join(" ").toLowerCase().includes(text)) continue;
    byRegion.set(region(a), [...(byRegion.get(region(a)) ?? []), a]);
  }
  const distance = (name: string) => (nearby.includes(name) ? nearby.indexOf(name) : nearby.length);
  return [...byRegion]
    .sort(([a], [b]) => Number(!a) - Number(!b) || distance(a) - distance(b) || a.localeCompare(b))
    .map(([name, activities]) => ({
      name: name || "No region",
      activities: activities.sort(
        (a, b) => Number(planned.has(a.id)) - Number(planned.has(b.id)) || a.name.localeCompare(b.name),
      ),
    }));
}
