"use client";

import { Check, X } from "lucide-react";
import { JoinedTrip } from "../../trips/JoinedTrip";
import { message } from "../../ui/message";
import { asksCompany } from "../dialogs/overlay";
import type { RecoveryState } from "../saving/Recovery";
import type { Planner } from "../usePlanner";

function JoinedNotice({
  view,
  openers,
  dialogs,
  saves,
  saving,
  notices,
}: Pick<Planner, "view" | "openers" | "dialogs" | "saves" | "saving" | "notices">) {
  const { cloudTrip, trip } = view;
  if (!cloudTrip.automatic || asksCompany(dialogs.overlay)) return null;
  return (
    <JoinedTrip
      cloudTrip={cloudTrip}
      busy={saving.busy}
      help={() => openers.show({ kind: "travelers", first: "help" })}
      dismiss={() =>
        void saves
          .persist(trip, trip, { traveler: { action: "dismiss" } })
          .catch((e: unknown) => notices.setNotice(message(e)))
      }
    />
  );
}

function ChoiceNotice({ travelers, saving }: Pick<Planner, "travelers" | "saving">) {
  if (!travelers.choiceDeferred) return null;
  return (
    <div className="notice" role="status">
      You can keep planning. Your choice to decide later hasn’t synced.
      <button
        className="outline-new"
        disabled={saving.busy}
        onClick={() => void travelers.changeTraveler({ action: "dismiss" })}
      >
        Retry saving choice
      </button>
    </div>
  );
}

function LostTripNotice({ work: { damaged, gone, unsaved } }: Pick<Planner, "work">) {
  if (!((gone || damaged) && unsaved)) return null;
  return (
    <div className="notice" role="alert">
      {gone ? "You no longer have access to this trip." : "This trip can only be read now."} Copy anything you
      need, then discard your unsaved changes.
    </div>
  );
}

function ResultNotice({
  page,
  notices,
  recovery,
}: Pick<Planner, "page" | "notices"> & { recovery: RecoveryState }) {
  const { result, undoable } = notices;
  return (
    <div role="status" aria-atomic="true">
      {result && (
        <p className="saved-feedback">
          <Check size={16} aria-hidden="true" /> <span>{result}</span>
          {page.compact && undoable && (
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
  );
}

function ErrorNotice({ notices: { dismiss, error }, saving }: Pick<Planner, "notices" | "saving">) {
  if (!error) return null;
  return (
    <div className="notice" role="alert">
      {error.text}
      {error.retry && (
        <button className="outline-new" disabled={saving.busy} onClick={error.retry}>
          Retry
        </button>
      )}
      <button className="icon" aria-label="Dismiss" onClick={dismiss}>
        <X size={16} />
      </button>
    </div>
  );
}

function InterestNotice({ interest, notices, saving }: Pick<Planner, "interest" | "notices" | "saving">) {
  if (!((saving.online || interest.unsaved) && interest.error && !notices.error)) return null;
  return (
    <div className="notice" role="alert">
      <span>Activity interest could not be updated. {interest.error}</span>
      <button className="outline-new" disabled={interest.writing} onClick={interest.refresh}>
        Reload interest
      </button>
    </div>
  );
}

function FailedEditNotice({
  page,
  panels,
  library: { edits },
}: Pick<Planner, "page" | "panels" | "library">) {
  const failed = edits.drafts.find((d) => d.error);
  if (!(failed && panels.selected?.id !== failed.id && panels.placed?.activityId !== failed.id)) return null;
  return (
    <div className="notice" role="alert">
      {edits.find(failed.id)?.name} · {failed.error}
      {edits.find(failed.id) ? (
        <button
          className="outline-new"
          onClick={() => {
            page.navigate(edits.find(failed.id)?.kind === "stay" ? "stay" : "activity");
            panels.switchTo({ kind: "details", id: failed.id, visits: false, focus: "error" });
          }}
        >
          Review edits
        </button>
      ) : (
        <button onClick={() => edits.discard(failed.id)}>Discard draft</button>
      )}
    </div>
  );
}

function SettingsNotice({ page, agenda }: Pick<Planner, "page" | "agenda">) {
  if (!(page.tab === "agenda" && agenda.failedSettings)) return null;
  return (
    <div role="alert" className="notice">
      Your {agenda.failedSettings} changed for this session. This device couldn’t save it.
      <button className="outline-new" onClick={agenda.retry}>
        Retry
      </button>
    </div>
  );
}

export function TripMessages({
  view,
  page,
  agenda,
  panels,
  openers,
  dialogs,
  saves,
  saving,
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
  return (
    <div className="workspace-messages">
      <JoinedNotice {...{ view, openers, dialogs, saves, saving, notices }} />
      <ChoiceNotice travelers={travelers} saving={saving} />
      <LostTripNotice work={work} />
      <ResultNotice page={page} notices={notices} recovery={recovery} />
      <ErrorNotice notices={notices} saving={saving} />
      <InterestNotice interest={interest} notices={notices} saving={saving} />
      <FailedEditNotice page={page} panels={panels} library={library} />
      <SettingsNotice page={page} agenda={agenda} />
    </div>
  );
}
