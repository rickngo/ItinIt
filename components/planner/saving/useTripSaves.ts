import { useRef, useState } from "react";
import { CloudConflictError, type CloudTrip, saveAccountSettings } from "@/lib/cloud";
import { editQuestions } from "@/lib/editQuestions";
import { type VisitItem, type TravelerAction, type Trip, validateTrip } from "@/lib/model";
import { type Edit, editName, foreseeEdit, keepMine, personalEdit } from "@/lib/planning";
import { changeReview } from "../../selection/changeReview";
import type { TripsStore } from "../../trips/useTrips";
import { sendEdit } from "./sendEdit";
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

function foreseen({ base, next }: Edit, shown: Trip, reviewed?: string[]) {
  try {
    return foreseeEdit(base, next, shown, reviewed);
  } catch {
    // The server decides, and the edit shows once it has.
    return;
  }
}

function mineFirst(base: Trip, next: Trip, latest: Trip) {
  try {
    return keepMine(base, next, latest);
  } catch {
    return;
  }
}

export function useTripSaves({
  trip,
  cloudTrip,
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
  cloudTrip: CloudTrip;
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
    const edit = { base, next };
    const plan = background ? foreseen(edit, saves.current(cloudTrip.trip), options.reviewed) : undefined;
    const write = () =>
      sendEdit({
        edit,
        cloudTrip,
        store,
        sent: sent.current,
        create,
        traveler,
        reviewed: options.reviewed,
        plan,
      });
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
      failed.current.delete(editName(edit));
      if (!plan) shown(saved.trip);
      return saved.trip;
    } catch (e) {
      if (!(e instanceof EarlierEditError)) {
        if (plan) {
          restoreHistory();
          setOwnEdit({ trip: store.latest(trip.id) ?? trip, kind: "returned" });
        }
        if (!create && !traveler) failed.current.set(editName(edit), edit);
      }
      if (editor) panels.bringBack(editor);
      setFailedEdit(overlay);
      throw e;
    }
  }
  const settle = async (
    next: Trip,
    base: Trip,
    { theirs, ...options }: EditOptions = {},
  ): Promise<Trip | undefined> => {
    try {
      return await persist(next, false, base, options);
    } catch (e) {
      if (!(e instanceof CloudConflictError) || !e.latest || options.traveler) throw e;
      const { latest } = e;
      const mine = mineFirst(base, next, latest);
      if (!mine) throw e;
      const choice = await new Promise<"mine" | "theirs" | undefined>((resolve) =>
        setClash({ theirs: changeReview(mine, latest, labels).rows, resolve }),
      );
      setClash(undefined);
      if (choice === "theirs") theirs?.();
      return choice === "mine" ? settle(mine, latest, { theirs, ...options }) : undefined;
    }
  };
  async function commitEdit(next: Trip, base: Trip, { adjust, countShown, ...options }: CommitOptions = {}) {
    validateTrip(next);
    for (const question of editQuestions(base, next, { labels, selfId: identity })) {
      if (question.kind === "separatePlans" && countShown) continue;
      if (
        (question.kind === "separatePlans" || (question.kind === "parent" && !question.changes.length)) &&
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
