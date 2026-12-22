"use client";

import type { Planner } from "./usePlanner";

/** An unsaved form that is out of sight, with the way back to it. */
export function DraftNotice({ planner }: { planner: Planner }) {
  const { draftLabel, otherDraft, paused, resume, setResumeId } = planner;
  return (
    otherDraft && (
      <div className="draft-notice paused-drafts">
        {paused.length === 1 ? (
          <span>Unsaved {draftLabel(otherDraft)}</span>
        ) : (
          <select
            aria-label="Unsaved drafts"
            value={otherDraft.initial.id}
            onChange={(e) => setResumeId(e.target.value)}
          >
            {paused.map((d) => (
              <option key={d.initial.id} value={d.initial.id}>
                Unsaved {draftLabel(d)}
              </option>
            ))}
          </select>
        )}
        {otherDraft.journeyError && <span role="alert">{otherDraft.journeyError}</span>}
        <button type="button" className="activity-link" onClick={() => resume(otherDraft)}>
          Resume
        </button>
      </div>
    )
  );
}
