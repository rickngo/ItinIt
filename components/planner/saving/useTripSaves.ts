import { useRef, useState } from "react";
import { CloudConflictError, type CloudTrip, type NewTrip, saveAccountSettings } from "@/lib/cloud";
import { editQuestions } from "@/lib/editQuestions";
import { type TravelerId, type TimedItem, type TravelerAction, type Trip, validateTrip } from "@/lib/model";
import { type Edit, editName, foreseeEdit, keepMine, personalEdit } from "@/lib/planning";
import { changeReview } from "../../selection/changeReview";
import type { TripsStore } from "../../trips/useTrips";
import { sendEdit } from "./sendEdit";
import { useEditQuestions } from "../dialogs/EditQuestions";
import type { OwnEdit } from "../../agenda/motion/changedPlans";
import { usePersonalHistory } from "./Recovery";
import type { Overlay } from "../dialogs/overlay";
import { EarlierEditError } from "./saveQueue";
import type { useSaveQueue } from "./useSaveQueue";
import { useVisitPanels, type VisitEditor } from "../panels/useVisitPanels";

export type SaveOptions = {
  /** Undo and Redo move a step themselves. Returns how to move it back. */
  remember?: () => () => void;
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
  adjust?: (visit: TimedItem) => void;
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
  queue,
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
  queue: ReturnType<typeof useSaveQueue>;
  history: ReturnType<typeof usePersonalHistory>;
  panels: ReturnType<typeof useVisitPanels>;
  overlay: Overlay | null;
  labels: Map<string, string>;
  identity?: TravelerId;
  starting: () => void;
}) {
  const [ownEdit, setOwnEdit] = useState<OwnEdit>();
  const [failedEdit, setFailedEdit] = useState<Overlay | null>(null);
  const { asking, ask, answer } = useEditQuestions();
  const [clash, setClash] = useState<{ theirs: string[]; resolve: (choice?: "mine" | "theirs") => void }>();
  const returned: OwnEdit | undefined = queue.returned && { trip: queue.returned, kind: "returned" };
  const sent = useRef(new Set<string>());
  const failed = useRef(new Map<string, Edit>());
  const repeated = (edit: Edit): Edit => failed.current.get(editName(edit)) ?? edit;

  async function persist(changed: Trip, from = trip, options: SaveOptions = {}) {
    const { base, next } = repeated({ base: from, next: changed });
    const { traveler, editor, remember, reviewed } = options;
    const background = !!(options.background || editor);
    const edit = { base, next };
    const plan = background ? foreseen(edit, queue.current(cloudTrip.trip), reviewed) : undefined;
    const write = (plan?: Trip) =>
      sendEdit({
        edit,
        cloudTrip,
        store,
        sent: sent.current,
        traveler,
        reviewed,
        plan,
      });
    const step = !remember && !traveler && personalEdit(base, next, options.label);
    let forget = () => {};
    const replan = traveler || remember ? undefined : (shown: Trip) => foreseen(edit, shown, reviewed);
    const saving = queue.run({ id: trip.id, plan, background, replan, write });
    setFailedEdit(null);
    starting();
    const shown = (trip: Trip) => {
      setOwnEdit({ trip, kind: remember ? "returned" : "edited" });
      if (remember) forget = remember();
      else if (step) forget = history.record(step);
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
      forget();
      if (!(e instanceof EarlierEditError)) {
        if (!traveler) failed.current.set(editName(edit), edit);
      }
      if (editor) panels.bringBack(editor);
      setFailedEdit(overlay);
      throw e;
    }
  }
  async function create(created: NewTrip) {
    setFailedEdit(null);
    starting();
    try {
      const write = () => store.create(created);
      return (await queue.run({ id: created.trip.id, background: false, write })).trip;
    } catch (e) {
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
      return await persist(next, base, options);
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
    saves: { create, persist, repeated, settle, commitEdit, answer, skipParentWarning },
    state: {
      asking,
      clash,
      failedEdit,
      ownEdit: ownEdit?.trip === trip ? ownEdit : returned,
    },
  };
}
export type TripSaves = ReturnType<typeof useTripSaves>["saves"];
