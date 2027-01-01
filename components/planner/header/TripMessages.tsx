"use client";

import { Check, X } from "lucide-react";
import { JoinedTrip } from "../../trips/Account";
import { message } from "../../ui/message";
import { chooseCompany } from "../dialogs/overlay";
import type { RecoveryState } from "../saving/Recovery";
import type { Planner } from "../usePlanner";

export function TripMessages({
  view,
  page,
  agenda,
  panels,
  openers,
  dialogs,
  saves: { persist },
  saving: { busy, online },
  travelers,
  notices,
  library,
  interest,
  work,
  recovery,
}: Pick<
  Planner,
  | "view"
  | "page"
  | "agenda"
  | "panels"
  | "openers"
  | "dialogs"
  | "saves"
  | "saving"
  | "travelers"
  | "notices"
  | "library"
  | "interest"
  | "work"
> & { recovery: RecoveryState }) {
  const { cloudTrip, trip } = view;
  const { compact, navigate, tab } = page;
  const { placed, selected } = panels;
  const { show } = openers;
  const { overlay } = dialogs;
  const { changeTraveler, choiceDeferred } = travelers;
  const { dismiss, error, result, setNotice, undoable } = notices;
  const { edits } = library;
  const { damaged, gone, unsaved } = work;
  const failed = edits.drafts.find((d) => d.error);
  return (
    <div className="workspace-messages">
      {cloudTrip.automatic && overlay !== chooseCompany && (
        <JoinedTrip
          cloudTrip={cloudTrip}
          busy={busy}
          help={() => show({ kind: "travelers", first: "help" })}
          dismiss={() =>
            void persist(trip, false, trip, { traveler: { action: "dismiss" } }).catch((e: unknown) =>
              setNotice(message(e)),
            )
          }
        />
      )}
      {choiceDeferred && (
        <div className="notice" role="status">
          You can keep planning. Your choice to decide later hasn’t synced.
          <button
            className="outline-new"
            disabled={busy}
            onClick={() => void changeTraveler({ action: "dismiss" })}
          >
            Retry saving choice
          </button>
        </div>
      )}
      {(gone || damaged) && unsaved && (
        <div className="notice" role="alert">
          {gone ? "You no longer have access to this trip." : "This trip can only be read now."} Copy anything
          you need, then discard your unsaved changes.
        </div>
      )}
      <div role="status" aria-atomic="true">
        {result && (
          <p className="saved-feedback">
            <Check size={16} aria-hidden="true" /> <span>{result}</span>
            {compact && undoable && (
              <button
                className="activity-link"
                disabled={recovery.disabled || !recovery.label("Undo")}
                onClick={() => recovery.perform("Undo")}
              >
                Undo
              </button>
            )}
          </p>
        )}
      </div>
      {error && (
        <div className="notice" role="alert">
          {error.text}
          {error.retry && (
            <button className="outline-new" disabled={busy} onClick={error.retry}>
              Retry
            </button>
          )}
          <button className="icon" aria-label="Dismiss" onClick={dismiss}>
            <X size={16} />
          </button>
        </div>
      )}
      {(online || interest.unsaved) && interest.error && !error && (
        <div className="notice" role="alert">
          <span>Activity interest could not be updated. {interest.error}</span>
          <button className="outline-new" disabled={interest.writing} onClick={interest.refresh}>
            Reload interest
          </button>
        </div>
      )}
      {failed && selected?.id !== failed.id && placed?.activityId !== failed.id && (
        <div className="notice" role="alert">
          {edits.find(failed.id)?.name} · {failed.error}
          {edits.find(failed.id) ? (
            <button
              className="outline-new"
              onClick={() => {
                navigate(edits.find(failed.id)?.kind === "stay" ? "stay" : "activity");
                panels.switchTo({ kind: "details", id: failed.id, visits: false, focus: "error" });
              }}
            >
              Review edits
            </button>
          ) : (
            <button onClick={() => edits.discard(failed.id)}>Discard draft</button>
          )}
        </div>
      )}
      {tab === "agenda" && agenda.failedSettings && (
        <div role="alert" className="notice">
          Your {agenda.failedSettings} changed for this session. This device couldn’t save it.
          <button className="outline-new" onClick={agenda.retry}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
