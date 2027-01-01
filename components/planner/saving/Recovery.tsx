import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Redo2, Undo2 } from "lucide-react";
import { CloudConflictError } from "@/lib/cloud";
import { EditConflict, type PersonalEdit, reverseEdit } from "@/lib/planning";
import type { SavedActivity, Trip } from "@/lib/model";
import { Dialog } from "../../ui/windows/Dialog";
import { ConfirmChange, Impact, type Review } from "../../selection/ConfirmChange";
import { saveError } from "../../ui/saveError";
import { changeReview } from "../../selection/changeReview";
import { useScoped } from "../../ui/hooks/useScoped";
import { focusIsLost } from "../pageFocus";
import type { useVisitPanels } from "../panels/useVisitPanels";
import { type Direction, type History, noHistory, recorded, skipped, taken } from "./personalHistory";
import { EarlierEditError } from "./saveQueue";
import type { TripSaves } from "./useTripSaves";
import { dialogInFront } from "../../ui/windows/openWindows";
import { useListener } from "../../ui/hooks/useListener";

export function usePersonalHistory(key: string) {
  const [histories, setHistories] = useState<Record<string, History>>({});
  const latest = useRef(histories);
  function change(next: (history: History) => History) {
    latest.current = { ...latest.current, [key]: next(latest.current[key] ?? noHistory) };
    setHistories(latest.current);
  }
  /** Returns how to take it back when it isn't saved. */
  function keep(changed: (history: History) => ReturnType<typeof taken>) {
    const { history, revert } = changed(latest.current[key] ?? noHistory);
    change(() => history);
    return () => change(revert);
  }
  return {
    history: histories[key] ?? noHistory,
    record: (edit: PersonalEdit) => keep((history) => recorded(history, edit)),
    take: (direction: Direction) => keep((history) => taken(history, direction)),
    skip: (direction: Direction) => change((history) => skipped(history, direction)),
  };
}

/** What Undo and Redo can take back on this trip, and a step that waits for an answer. */
export function useRecall(historyKey: string) {
  const history = usePersonalHistory(historyKey);
  const decision = useScoped<Decision | undefined>(historyKey, undefined);
  return { historyKey, history, decision };
}

export type Decision = { base: Trip; direction: Direction; next: Trip; review: Review; error?: string };
export function useRecovery({
  disabled,
  labels,
  panels,
  persist,
  recall: {
    history: { history, take, skip },
    historyKey,
    decision: [decision, show],
  },
  selected,
  setResult,
  trip,
}: {
  disabled: boolean;
  labels: Map<string, string>;
  panels: ReturnType<typeof useVisitPanels>;
  persist: TripSaves["persist"];
  recall: ReturnType<typeof useRecall>;
  selected?: SavedActivity;
  setResult: (text: string) => void;
  trip: Trip;
}) {
  const [conflict, block] = useScoped<Direction | undefined>(historyKey, undefined);
  async function save(next: Trip, notice: string, base: Trip, remember: () => () => void) {
    await persist(next, base, {
      background: true,
      remember,
      afterShown: () => {
        if (panels.active || (selected && !next.activities.some((a) => a.id === selected.id)))
          panels.switchTo();
      },
    });
    setResult(notice);
  }
  const label = (direction: Direction) => history[direction].at(-1)?.label;
  async function commit(proposal: Decision) {
    if (disabled) return;
    const { direction, next } = proposal;
    const notice = (direction === "Undo" ? "Undone" : "Redone") + " · " + label(direction);
    show(undefined);
    try {
      await save(next, notice, proposal.base, () => {
        const revert = flushSync(() => take(direction));
        if (focusIsLost()) document.querySelector<HTMLButtonElement>(".recovery button:enabled")?.focus();
        return revert;
      });
    } catch (e) {
      if (e instanceof EarlierEditError) return;
      if (e instanceof EditConflict || e instanceof CloudConflictError) block(direction);
      else show({ ...proposal, error: saveError(e) });
    }
  }
  function propose(proposal: Decision) {
    const { bookings, overlaps } = proposal.review;
    if (bookings.length || overlaps.length) show(proposal);
    else void commit(proposal);
  }
  function perform(direction: Direction) {
    const step = history[direction].at(-1);
    if (!step || disabled || decision || conflict) return;
    try {
      const next = reverseEdit(step, trip);
      propose({ base: trip, direction, next, review: changeReview(trip, next, labels) });
    } catch {
      block(direction);
    }
  }
  useListener("document", "keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      !(e.ctrlKey || e.metaKey) ||
      !(e.target instanceof HTMLElement) ||
      e.target.isContentEditable ||
      e.target.closest("input,textarea,select,[role=textbox]") ||
      dialogInFront()
    )
      return;
    const key = e.key.toLowerCase();
    if (key !== "z" && !(key === "y" && e.ctrlKey)) return;
    e.preventDefault();
    if (!e.repeat) perform(key === "y" || e.shiftKey ? "Redo" : "Undo");
  });
  return { label, perform, commit, disabled, decision, show, conflict, block, skip };
}
export type RecoveryState = ReturnType<typeof useRecovery>;

export function RecoveryButtons({ recovery, words = false }: { recovery: RecoveryState; words?: boolean }) {
  const { label, perform, disabled } = recovery;
  return (
    <div className="recovery" role="group" aria-label="My edits this session">
      {(["Undo", "Redo"] as const).map((direction) => {
        const Icon = direction === "Undo" ? Undo2 : Redo2;
        const keys = direction === "Undo" ? "⌘/Ctrl+Z" : "⌘/Ctrl+Shift+Z";
        const step = label(direction);
        return (
          <button
            key={direction}
            className="activity-link"
            aria-label={direction}
            aria-keyshortcuts={
              direction === "Undo" ? "Meta+z Control+z" : "Meta+Shift+z Control+Shift+z Control+y"
            }
            aria-description={step}
            data-hint={
              step
                ? direction + " " + step + " · " + keys
                : "No changes to " + direction.toLowerCase() + " this session"
            }
            disabled={!step || disabled}
            onClick={() => perform(direction)}
          >
            <Icon size={16} />
            {words && <span>{direction}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function RecoveryDialogs({ recovery }: { recovery: RecoveryState }) {
  const { label, commit, disabled, decision, show, conflict, block, skip } = recovery;
  return (
    <>
      {decision && (
        <Dialog
          title={decision.direction + " · " + label(decision.direction)}
          onClose={() => show(undefined)}
        >
          <div className="form group-edit">
            <div className="group-body">
              <Impact review={decision.review} />
            </div>
            <ConfirmChange
              review={decision.review}
              button={decision.direction + " change"}
              disabled={disabled}
              close={() => show(undefined)}
              submit={() => commit(decision)}
              error={decision.error}
            />
          </div>
        </Dialog>
      )}
      {conflict && (
        <Dialog title="A newer edit needs review" onClose={() => block(undefined)}>
          <div className="form">
            <p>
              <strong>{label(conflict)}</strong> or a related plan was changed by someone else. {conflict}{" "}
              stopped to protect the newer work. Nothing was changed.
            </p>
            <p>Review the latest plan or skip this step to reach your other edits.</p>
            <footer>
              <button
                className="outline-new"
                onClick={() => {
                  skip(conflict);
                  block(undefined);
                }}
              >
                Skip this step
              </button>
              <button className="primary" data-autofocus onClick={() => block(undefined)}>
                Review latest plan
              </button>
            </footer>
          </div>
        </Dialog>
      )}
    </>
  );
}
