import { z } from "zod";
import type { TripSection } from "../address";
import { rpc } from "./client";

export type Feedback = {
  id: string;
  message: string;
  trip: string;
  section: TripSection;
  screenshot?: string;
};

/** The database adds who sent it and when. */
export async function sendFeedback({ id, message, trip, section, screenshot }: Feedback): Promise<void> {
  await rpc("itinit_send_feedback", z.unknown(), {
    p_report: id,
    p_message: message.trim(),
    p_trip: trip,
    p_section: section,
    p_version: process.env.COMMIT || "local",
    p_browser: `${navigator.userAgent} · ${innerWidth} × ${innerHeight}`.slice(-500),
    p_screenshot: screenshot,
  });
}
