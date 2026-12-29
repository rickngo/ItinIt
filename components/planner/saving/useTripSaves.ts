import { useRef, useState } from "react";
import {
  changeCloudTraveler,
  CloudConflictError,
  type CloudTrip,
  createCloudTrip,
  DamagedTripError,
  isOpened,
  saveAccountSettings,
  saveCloudTrip,
  TripAccessError,
} from "@/lib/cloud";
import { editQuestions } from "@/lib/editQuestions";
import { type VisitItem, type TravelerAction, type Trip, validateTrip } from "@/lib/model";
import {
  afterOwnEdits,
  type Edit,
  editName,
  foreseeEdit,
  keepMine,
  personalEdit,
  sameTrip,
  sentVersions,
} from "@/lib/planning";
import { changeReview } from "../../selection/changeReview";
import type { TripsStore } from "../../trips/useTrips";
import { useEditQuestions } from "../dialogs/EditQuestions";
import type { OwnEdit } from "../../agenda/motion/changedPlans";
import { usePersonalHistory } from "./Recovery";
import type { Overlay } from "../dialogs/overlay";
import { EarlierEditError, useSaveQueue } from "./useSaveQueue";
import { useVisitPanels, type VisitEditor } from "../panels/useVisitPanels";

export type SaveOptions = {
  recovery?: boolean;
  label?: string;
  reviewed?: string[];
  traveler?: TravelerAction;
  background?: boolean;
  editor?: VisitEditor;
  afterShown?: () => void;
};
type EditOptions = Pick<SaveOptions, "traveler" | "background" | "editor" | "afterShown"> & {
  theirs?: () => void;
};
type CommitOptions = EditOptions & {
  adjust?: (visit: VisitItem) => void;
  countShown?: boolean;
};

function unlessConflict(e: unknown) {
  if (!(e instanceof CloudConflictError)) throw e;
}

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
  starting: () => void;
}) {
  const [ownEdit, setOwnEdit] = useState<OwnEdit>();
  const [failedEdit, setFailedEdit] = useState<Overlay | null>(null);
  const { asking, ask, answer } = useEditQuestions();
  const [clash, setClash] = useState<{ theirs: string[]; resolve: (choice?: "mine" | "theirs") => void }>();
  const sent = useRef(new Set<string>());
  const failed = useRef(new Map<string, Edit>());
  const repeated = (edit: Edit): Edit => failed.current.get(editName(edit)) ?? edit;

  async function persist(changed: Trip, create = false, from = trip, options: SaveOptions = {}) {
    const { base, next } = create ? { base: from, next: changed } : repeated({ base: from, next: changed });
    const { traveler, editor } = options;
    const background = !!(options.background || editor);
    let plan: Trip | undefined;
    if (background)
      try {
        plan = foreseeEdit(base, next, saves.current(cloudEntry.trip), options.reviewed);
      } catch {
        // The server decides, and the edit shows once it has.
      }
    const step = !create && !options.recovery && !traveler && personalEdit(base, next, options.label);
    const restoreHistory = history.snapshot();
    const saving = saves.run(trip.id, write, background, plan);
    setFailedEdit(null);
    starting();
    const shown = (trip: Trip) => {
      setOwnEdit({ trip, kind: options.recovery ? "returned" : "edited" });
      if (step) history.record(step);
      options.afterShown?.();
    };
    if (editor) panels.send(editor);
    if (plan) shown(plan);
    try {
      const saved = await saving;
      failed.current.delete(editName({ base, next }));
      if (!plan) shown(saved.trip);
      return saved.trip;
    } catch (e) {
      if (!(e instanceof EarlierEditError)) {
        if (plan) {
          restoreHistory();
          setOwnEdit({ trip: store.latest(trip.id) ?? trip, kind: "returned" });
        }
        if (!create && !traveler) failed.current.set(editName({ base, next }), { base, next });
      }
      if (editor) panels.bringBack(editor);
      setFailedEdit(overlay);
      throw e;
    }

    function send(edit: Edit, latest: CloudTrip) {
      for (const version of sentVersions(edit)) sent.current.add(version);
      return saveCloudTrip(edit, latest, options.reviewed);
    }

    function keep(saved: CloudTrip) {
      if (plan && sameTrip(plan, saved.trip)) saved.trip = plan;
      store.wrote(saved);
      store.setTrips((prev) => [saved, ...prev.filter((c) => c.trip.id !== next.id)]);
      return saved;
    }

    async function write() {
      try {
        if (traveler) return keep(await changeCloudTraveler(cloudEntry, traveler));
        return keep(
          await (create ? createCloudTrip(next) : send({ base, next }, store.entry(trip.id) ?? cloudEntry)),
        );
      } catch (e) {
        if (e instanceof DamagedTripError) store.hold(await store.reload({ only: [trip.id] }));
        else if (e instanceof CloudConflictError || e instanceof TripAccessError || traveler) {
          const latest = await store.reload({ only: [trip.id] });
          const refreshed = latest.filter(isOpened).find((row) => row.trip.id === trip.id);
          if (!refreshed) {
            store.hold(latest);
            throw new TripAccessError();
          }
          if (e instanceof CloudConflictError && !create && !traveler) {
            const own = afterOwnEdits({ base, next }, refreshed.trip, sent.current);
            const saved = own && (await send(own, refreshed).catch(unlessConflict));
            if (saved) return keep(saved);
          }
          store.apply(latest);
          if (traveler && refreshed.revision !== cloudEntry.revision) throw new CloudConflictError();
          if (e instanceof CloudConflictError) e.latest = refreshed.trip;
        }
        throw e;
      }
    }
  }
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
  async function commitEdit(next: Trip, base: Trip, { adjust, countShown, ...options }: CommitOptions = {}) {
    validateTrip(next);
    for (const question of editQuestions(base, next, { labels, selfId: identity })) {
      if (question.kind === "split" && countShown) continue;
      if (
        (question.kind === "split" || (question.kind === "parent" && !question.changes.length)) &&
        store.account?.settings.skipParentWarning
      )
        continue;
      const reply = await ask(question);
      if (reply === "adjust" && question.kind === "overlap") adjust?.(question.visit);
      if (reply !== "confirm") return false;
    }
    return settle(next, base, options);
  }

  const skipParentWarning = async () =>
    store.keepSettings(await saveAccountSettings({ skipParentWarning: true }));

  return {
    persist,
    repeated,
    settle,
    commitEdit,
    asking,
    answer,
    skipParentWarning,
    clash,
    failedEdit,
    ownEdit,
  };
}
export type TripSaves = ReturnType<typeof useTripSaves>;
