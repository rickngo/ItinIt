export type AreaPart = "region" | "subRegion";
export type PlaceFillTarget = AreaPart | "address" | "price" | "cancellation";

export const areaPrompts: Record<AreaPart, string> = {
  region: "Add region",
  subRegion: "Add subregion",
};

export const missingArea = (region?: string, subRegion?: string): AreaPart | undefined =>
  !region?.trim() ? (subRegion?.trim() ? undefined : "region") : subRegion?.trim() ? undefined : "subRegion";
