import { sameName } from "@/lib/model";
import { type Area, areaOf } from "../map/chosenPlace";
import type { Values } from "./activityValues";

type FullArea = Pick<Values, "region" | "subRegion">;
export type AreaChoice = { before: FullArea; yours: FullArea; googles: FullArea; offered: boolean };

export const sameArea = (a: FullArea, b: FullArea) =>
  sameName(a.region, b.region) && sameName(a.subRegion, b.subRegion);

const filledIn = (area: FullArea, { region, subRegion }: Area): FullArea => ({
  region: region || area.region,
  subRegion: subRegion || area.subRegion,
});

function areaFromGoogle(found: Area, yours: FullArea): FullArea {
  if (!found.region) return yours;
  return sameName(found.region, yours.region)
    ? filledIn(yours, { subRegion: found.subRegion })
    : { region: found.region, subRegion: found.subRegion ?? "" };
}

export function choiceOfArea(found: Area, now: FullArea, last?: AreaChoice): AreaChoice {
  const untouched = last && (sameArea(now, last.yours) || sameArea(now, last.googles));
  const before = untouched ? last.before : { region: now.region, subRegion: now.subRegion };
  const yours = filledIn(before, areaOf(found, before));
  const googles = areaFromGoogle(found, yours);
  return { before, yours, googles, offered: !sameArea(yours, googles) };
}
