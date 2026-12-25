import { z } from "zod";
import { rpc } from "./client";

const interests = z.array(z.object({ activityId: z.string(), userId: z.string(), name: z.string() }));
export type ActivityInterest = z.infer<typeof interests>[number];

export const loadActivityInterests = (tripId: string) =>
  rpc("itinit_activity_interests", interests, { p_id: tripId });

export const setActivityInterest = (tripId: string, activityId: string, interested: boolean) =>
  rpc("itinit_set_activity_interest", interests, {
    p_id: tripId,
    p_activity_id: activityId,
    p_interested: interested,
  });
