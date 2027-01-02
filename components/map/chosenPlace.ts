import { type ItemDraft, sameName } from "@/lib/model";

export type ChosenPlace = {
  name: string;
  location: string;
  placeId: string;
  region?: string;
  subRegion?: string;
};
export type Area = { region?: string; subRegion?: string };

export function areaOf(place: Area, chosen: Area): Area {
  if (!chosen.region?.trim()) return { region: place.region, subRegion: place.subRegion };
  const inRegion = sameName(place.region, chosen.region);
  return inRegion && !chosen.subRegion?.trim() ? { subRegion: place.subRegion } : {};
}

export const noPlace = { location: "", placeId: undefined, spot: undefined, region: "", subRegion: "" };

export const withPlace = <Draft extends ItemDraft>(draft: Draft, { name, ...place }: ChosenPlace): Draft => ({
  ...draft,
  ...place,
  spot: undefined,
  title: name,
});

export const withName = <Draft extends ItemDraft>(draft: Draft, title: string): Draft => ({
  ...draft,
  ...(!title.trim() && draft.placeId && noPlace),
  title,
});
