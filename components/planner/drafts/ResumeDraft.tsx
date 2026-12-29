import { FilePen } from "lucide-react";
import type { Planner } from "../usePlanner";

export function ResumeDraft({ page, drafts }: Pick<Planner, "page" | "drafts">) {
  const { compact } = page;
  const { draftLabel, paused, resumable, resume } = drafts;
  if (compact && !resumable) return null;
  const label =
    paused.length > 1 ? paused.length + " unsaved drafts" : resumable && "Unsaved " + draftLabel(resumable);
  return (
    <button
      type="button"
      className="icon resume-draft"
      style={resumable ? undefined : { visibility: "hidden" }}
      aria-label="Resume"
      aria-description={label}
      data-hint={label}
      onClick={() => resumable && resume(resumable)}
    >
      <FilePen size={16} aria-hidden="true" />
    </button>
  );
}
