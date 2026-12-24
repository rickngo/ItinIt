import { FilePen } from "lucide-react";
import type { Planner } from "./usePlanner";

/** Returns to unsaved work once its panel is closed. */
export function ResumeDraft({ planner }: { planner: Planner }) {
  const { compact, draftLabel, navigate, paused, resumable, resume, sideOpen, unfinished } = planner;
  const canResume = Boolean(resumable || (unfinished && !sideOpen));
  // Desktop keeps its place open, so that nothing beside it moves.
  if (compact && !canResume) return null;
  const label = !resumable
    ? "Unfinished activity"
    : paused.length > 1
      ? paused.length + " unsaved drafts"
      : "Unsaved " + draftLabel(resumable);
  return (
    <button
      type="button"
      className="icon resume-draft"
      style={canResume ? undefined : { visibility: "hidden" }}
      aria-label="Resume"
      aria-description={label}
      data-hint={label}
      onClick={() => (resumable ? resume(resumable) : navigate("activity"))}
    >
      <FilePen size={16} aria-hidden="true" />
    </button>
  );
}
