import { z } from "zod";

/** As the database writes it, so that the same ID is always the same text. */
export const id = z.guid().lowercase();

export const accountId = id.brand<"Account">();
export const tripId = id.brand<"Trip">();
export const travelerId = id.brand<"Traveler">();
export const activityId = id.brand<"Activity">();
export const modeId = id.brand<"Mode">();
export const ideaId = id.brand<"Idea">();
export const visitId = id.brand<"Visit">();
export const stayId = id.brand<"Stay">();
export const transportId = id.brand<"Transport">();
export const legId = id.brand<"Leg">();
export const nightOverrideId = id.brand<"NightOverride">();
export const separatePlansId = id.brand<"SeparatePlans">();
export const pathId = id.brand<"Path">();

export const idKinds = { account: accountId, trip: tripId, traveler: travelerId, activity: activityId };

export type AccountId = z.infer<typeof accountId>;
export type TripId = z.infer<typeof tripId>;
export type TravelerId = z.infer<typeof travelerId>;
export type ActivityId = z.infer<typeof activityId>;
export type ModeId = z.infer<typeof modeId>;
export type IdeaId = z.infer<typeof ideaId>;
export type VisitId = z.infer<typeof visitId>;
export type StayId = z.infer<typeof stayId>;
export type TransportId = z.infer<typeof transportId>;
export type LegId = z.infer<typeof legId>;
type NightOverrideId = z.infer<typeof nightOverrideId>;
export type SeparatePlansId = z.infer<typeof separatePlansId>;
export type PathId = z.infer<typeof pathId>;
/** Fits every kind: a new ID, or one from the page's text that is still to be looked up. */
export type AnyId = AccountId &
  TripId &
  TravelerId &
  ActivityId &
  ModeId &
  IdeaId &
  VisitId &
  StayId &
  TransportId &
  LegId &
  NightOverrideId &
  SeparatePlansId &
  PathId;
export type ItemId = ActivityId | IdeaId | VisitId | StayId | LegId;
export type SelectedId = ItemId | SeparatePlansId;

export const isId = (value: string) => id.safeParse(value).success;
