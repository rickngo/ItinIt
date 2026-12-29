import { z } from "zod";
import { idsOf, type Scope } from "../scope";
import { rpc } from "./client";

const interests = z.array(z.object({ activityId: z.string(), userId: z.string(), name: z.string() }));
export type ActivityInterest = z.infer<typeof interests>[number];

export const loadActivityInterests = (tripId: string, activities: Scope) =>
  rpc("itinit_activity_interests", interests, { p_id: tripId, p_activities: idsOf(activities) ?? null });

/** Answers with everybody’s interest in that activity. */
export const setActivityInterest = (tripId: string, activityId: string, interested: boolean) =>
  rpc("itinit_set_activity_interest", interests, {
    p_id: tripId,
    p_activity_id: activityId,
    p_interested: interested,
    p_alone: true,
  });
