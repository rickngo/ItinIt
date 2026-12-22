import { useState } from "react";
import {
  changeCloudTraveler,
  CloudConflictError,
  type CloudTrip,
  getWarningPreference,
  saveCloudTrip,
  TripAccessError,
} from "@/lib/cloud";
import { editQuestions } from "@/lib/editQuestions";
import { type TimedItem, type TravelerAction, type Trip, validateTrip } from "@/lib/model";
import { foreseeEdit, keepMine, personalEdit, sameTrip } from "@/lib/planning";
import { changeReview } from "../selection/changeReview";
import type { TripsStore } from "../trips/useTrips";
import { useEditQuestions } from "./EditQuestions";
import { usePersonalHistory } from "./Recovery";
import type { Overlay } from "./overlay";
import { EarlierEditError, useSaveQueue } from "./useSaveQueue";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

export type SaveOptions = {
  recovery?: boolean;
  label?: string;
  reviewed?: string[];
  traveler?: TravelerAction;
  /** Shows the change right away and saves it while the planner stays usable. */
  background?: boolean;
  /** Also saves in the background. The form leaves the screen, and returns if its save fails. */
  editor?: VisitEditor;
  /** Runs once the change is on screen. */
  shown?: () => void;
};
/** What happens when the traveler prefers the version that was saved first. */
type EditOptions = Pick<SaveOptions, "traveler" | "background" | "editor" | "shown"> & {
  theirs?: () => void;
};
type CommitOptions = EditOptions & {
  /** Opens the entry whose time overlaps, for the traveler to change. */
  adjust?: (visit: TimedItem) => void;
  /** The open form that shows its own booking question. */
  editorId?: string;
  /** The transport form already showed what happens to its bookings. */
  reviewedJourney?: boolean;
};

/**
 * Every change to the open trip goes through here: questions about what it affects, then the
 * save, then a choice when someone else changed the same thing first.
 */
export function useTripSaves({
  trip,
  cloudEntry,
  store,
  saves,
  history,
  panels,
  overlay,
  labels,
  identity,
  starting,
}: {
  trip: Trip;
  cloudEntry: CloudTrip;
  store: TripsStore;
  saves: ReturnType<typeof useSaveQueue>;
  history: ReturnType<typeof usePersonalHistory>;
  panels: ReturnType<typeof useVisitPanels>;
  overlay: Overlay | null;
  labels: Map<string, string>;
  identity?: string;
  /** Clears the messages about the previous save. */
  starting: () => void;
}) {
  const [failedEdit, setFailedEdit] = useState<Overlay | null>(null);
  const { asking, ask, answer } = useEditQuestions();
  const [clash, setClash] = useState<{ theirs: string[]; resolve: (choice?: "mine" | "theirs") => void }>();
  async function persist(next: Trip, create = false, base = trip, options: SaveOptions = {}) {
    const { traveler, editor } = options;
    const background = !!(options.background || editor);
    let plan: Trip | undefined;
    if (background)
      try {
        plan = foreseeEdit(base, next, saves.current(cloudEntry.trip), options.reviewed);
      } catch {
        // The server has the last word, and its answer explains the conflict.
      }
    const step = !create && !options.recovery && !traveler && personalEdit(base, next, options.label);
    const restoreHistory = history.snapshot();
    const sent = saves.run(trip.id, write, background, plan);
    setFailedEdit(null);
    starting();
    const shown = () => {
      if (step) history.record(step);
      options.shown?.();
    };
    if (editor) panels.send(editor);
    if (plan) shown();
    try {
      const saved = await sent;
      if (!plan) shown();
      return saved.trip;
    } catch (e) {
      // An edit that was waiting is already gone from the history that the failed one restored.
      if (plan && !(e instanceof EarlierEditError)) restoreHistory();
      if (editor) panels.bringBack(editor);
      setFailedEdit(overlay);
      throw e;
    }

    async function write() {
      try {
        const saved = traveler
          ? await changeCloudTraveler(cloudEntry, traveler)
          : await saveCloudTrip(
              next,
              create ? null : cloudEntry.revision,
              create ? undefined : base,
              options.reviewed,
            );
        // Keep the plan on screen when the server agrees, so that nothing is drawn again.
        if (plan && sameTrip(plan, saved.trip)) saved.trip = plan;
        store.wrote(saved);
        store.setTrips((prev = []) => [saved, ...prev.filter((c) => c.trip.id !== next.id)]);
        return saved;
      } catch (e) {
        if (e instanceof CloudConflictError || e instanceof TripAccessError || traveler) {
          const latest = await store.reload();
          const refreshed = latest.find((row) => row.trip.id === trip.id);
          // Without the trip, wait for any draft to be copied or discarded.
          if (!refreshed) {
            store.hold(latest);
            throw new TripAccessError();
          }
          store.apply(latest);
          // Never carry an override or a switch confirmation onto a newer review.
          if (traveler && refreshed.revision !== cloudEntry.revision) throw new CloudConflictError();
          if (e instanceof CloudConflictError) e.latest = refreshed.trip;
        }
        throw e;
      }
    }
  }
  /** Saves an edit. When someone else changed the same thing first, the traveler picks a version. */
  async function settle(
    next: Trip,
    base: Trip,
    { theirs, ...options }: EditOptions = {},
  ): Promise<Trip | undefined> {
    try {
      return await persist(next, false, base, options);
    } catch (e) {
      if (!(e instanceof CloudConflictError) || !e.latest || options.traveler) throw e;
      const { latest } = e;
      let mine: Trip;
      try {
        mine = keepMine(base, next, latest);
      } catch {
        throw e;
      }
      const choice = await new Promise<"mine" | "theirs" | undefined>((resolve) =>
        setClash({ theirs: changeReview(mine, latest, labels).rows, resolve }),
      );
      setClash(undefined);
      if (choice === "theirs") theirs?.();
      return choice === "mine" ? settle(mine, latest, { theirs, ...options }) : undefined;
    }
  }
  /** Asks about whatever an edit would affect, one question at a time, and saves it once each is confirmed. */
  async function commitEdit(
    next: Trip,
    base: Trip,
    { adjust, editorId, reviewedJourney, ...options }: CommitOptions = {},
  ) {
    validateTrip(next);
    for (const question of editQuestions(base, next, { labels, selfId: identity, reviewedJourney })) {
      if (question.kind === "outing" && !question.changes.length && (await getWarningPreference())) continue;
      const reply = await ask(question, editorId);
      if (reply === "adjust" && question.kind === "overlap") adjust?.(question.visit);
      if (reply !== "confirm") return false;
    }
    return settle(next, base, options);
  }

  return { persist, settle, commitEdit, asking, answer, clash, failedEdit };
}
export type TripSaves = ReturnType<typeof useTripSaves>;
