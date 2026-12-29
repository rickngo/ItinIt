import { sameName, type Trip } from "../model";
import type { Edits } from "./oneClock";

/** Two people can add the same mode at the same time. Both then use the one that was saved first. */
export function joinModes({ base, next, latest }: Edits): Trip {
  const twins = new Map(
    next.modes.flatMap(({ id, name, type }) => {
      const known = [...base.modes, ...latest.modes].some((m) => m.id === id);
      const twin = latest.modes.find((m) => sameName(m.name, name) && m.type === type);
      return !known && twin ? [[id, twin.id] as const] : [];
    }),
  );
  if (!twins.size) return next;
  const joined = structuredClone(next);
  joined.modes = joined.modes.filter((m) => !twins.has(m.id));
  for (const leg of joined.transport.flatMap((j) => j.legs))
    if (leg.modeId) leg.modeId = twins.get(leg.modeId) ?? leg.modeId;
  return joined;
}
