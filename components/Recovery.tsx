import { useEffect, useLayoutEffect, useState } from "react";
import { Undo2, Redo2 } from "lucide-react";
import { CloudConflictError } from "@/lib/cloud";
import { EditConflict, reverseEdit, type PersonalEdit } from "@/lib/planning";
import type { Trip } from "@/lib/model";
import { Dialog } from "./Dialog";
import { Impact, ConfirmChange, saveError, type Review } from "./GroupEdits";
import { changeReview } from "./changeReview";
import { useItineraryNames } from "./ItineraryNames";

type Direction = "Undo" | "Redo";
type History = Record<Direction, PersonalEdit[]>;
export function usePersonalHistory(key: string) {
  const [histories, update] = useState<Record<string, History>>({});
  const history = histories[key] ?? { Undo: [], Redo: [] };
  function record(step: PersonalEdit) {
    update((all) => ({ ...all, [key]: { Undo: [...(all[key]?.Undo ?? []), step], Redo: [] } }));
  }
  function finish(direction: Direction, skip = false) {
    const other = direction === "Undo" ? "Redo" : "Undo";
    update((all) => {
      const current = all[key];
      const step = current[direction].at(-1)!;
      return {
        ...all,
        [key]: {
          ...current,
          [direction]: current[direction].slice(0, -1),
          [other]: skip
            ? current[other]
            : [...current[other], { before: step.after, after: step.before, label: step.label }],
        },
      };
    });
  }
  return { history, record, finish };
}

type Decision = { base: Trip; direction: Direction; next: Trip; review: Review; error?: string };
export function Recovery({
  trip,
  history,
  finish,
  disabled,
  save,
  onFailure,
}: {
  onFailure: (failed: boolean) => void;
  trip: Trip;
  disabled: boolean;
  save: (next: Trip, notice: string, base: Trip) => Promise<void>;
} & ReturnType<typeof usePersonalHistory>) {
  const labels = useItineraryNames();
  const [decision, show] = useState<Decision>();
  const [conflict, block] = useState<Direction>();
  const [sending, setSending] = useState(false);
  useEffect(() => {
    onFailure(!!decision?.error);
  }, [onFailure, decision?.error]);
  const label = (direction: Direction) => history[direction].at(-1)?.label;
  async function commit(proposal: Decision) {
    if (sending || disabled) return;
    const { direction, next } = proposal;
    setSending(true);
    try {
      await save(
        next,
        (direction === "Undo" ? "Undone" : "Redone") + " · " + label(direction),
        proposal.base,
      );
      finish(direction);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          document.querySelector<HTMLButtonElement>(".recovery button:enabled")?.focus();
      });
      show(undefined);
    } catch (e) {
      if (e instanceof EditConflict || e instanceof CloudConflictError) {
        show(undefined);
        block(direction);
      } else show({ ...proposal, error: saveError(e) });
    } finally {
      setSending(false);
    }
  }
  function perform(direction: Direction) {
    const step = history[direction].at(-1);
    if (!step || sending || disabled || decision || conflict) return;
    try {
      const next = reverseEdit(step, trip);
      const review = changeReview(trip, next, labels);
      const proposal = { base: trip, direction, next, review };
      if (review.bookings.length || review.overlaps.length) show(proposal);
      else void commit(proposal);
    } catch {
      block(direction);
    }
  }
  // Before the paint, so that a key pressed as the buttons turn on is not lost.
  useLayoutEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        !(e.target instanceof HTMLElement) ||
        e.target.isContentEditable ||
        e.target.closest("input,textarea,select,[role=textbox]") ||
        document.querySelector("dialog[open]")
      )
        return;
      const key = e.key.toLowerCase();
      if (key !== "z" && !(key === "y" && e.ctrlKey)) return;
      e.preventDefault();
      if (!e.repeat) perform(key === "y" || e.shiftKey ? "Redo" : "Undo");
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });
  return (
    <>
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
              disabled={!step || disabled || sending}
              onClick={() => perform(direction)}
            >
              <Icon size={16} />
            </button>
          );
        })}
      </div>
      {decision && (
        <Dialog
          title={decision.direction + " · " + label(decision.direction)}
          onClose={() => {
            if (!sending) show(undefined);
          }}
        >
          <div className="form group-edit">
            <div className="group-body">
              <Impact review={decision.review} />
            </div>
            <ConfirmChange
              review={decision.review}
              button={decision.direction + " change"}
              disabled={disabled || sending}
              close={() => {
                if (!sending) show(undefined);
              }}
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
                onClick={() => {
                  finish(conflict, true);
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
