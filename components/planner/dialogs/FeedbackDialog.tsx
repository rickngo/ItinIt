"use client";

import { feedbackSent } from "../../feedback/feedbackDraft";
import { SendFeedback } from "../../feedback/SendFeedback";
import type { Planner } from "../usePlanner";

export function FeedbackDialog({
  view,
  page,
  dialogs: { feedback },
  notices,
}: Pick<Planner, "view" | "page" | "dialogs" | "notices">) {
  if (!feedback.shown) return null;
  return (
    <SendFeedback
      drafts={feedback.drafts}
      trip={view.trip.id}
      section={page.tab}
      close={() => feedback.show(false)}
      done={() => {
        feedback.show(false);
        notices.setResult(feedbackSent);
      }}
    />
  );
}
