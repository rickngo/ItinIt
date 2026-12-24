import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { CloudConflictError } from "@/lib/cloud";
import { EditConflict, type PersonalEdit, reverseEdit } from "@/lib/planning";
import type { Trip } from "@/lib/model";
import { Dialog } from "../ui/Dialog";
import { ConfirmChange, Impact, type Review } from "../selection/ConfirmChange";
import { saveError } from "../ui/saveError";
import { changeReview } from "../selection/changeReview";
import { useScoped } from "../ui/useScoped";
import type { Planner } from "./usePlanner";
import { EarlierEditError } from "./useSaveQueue";

type Direction = "Undo" | "Redo";
type History = Record<Direction, PersonalEdit[]>;
export function usePersonalHistory(key: string) {
  const [histories, setHistories] = useState<Record<string, History>>({});
  const latest = useRef(histories);
  function update(change: (all: Record<string, History>) => Record<string, History>) {
    latest.current = change(latest.current);
    setHistories(latest.current);
  }
  const history = histories[key] ?? { Undo: [], Redo: [] };
  function record(step: PersonalEdit) {
    update((all) => ({ ...all, [key]: { Undo: [...(all[key]?.Undo ?? []), step], Redo: [] } }));
  }
  function finish(direction: Direction, skip = false) {
    const other = direction === "Undo" ? "Redo" : "Undo";
    update((all) => {
      const current = all[key]!;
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
  /** Remembers the history as it is now, and returns a way back to it. */
  function snapshot() {
    const before = latest.current[key] ?? { Undo: [], Redo: [] };
    return () => update((all) => ({ ...all, [key]: before }));
  }
  return { history, record, finish, snapshot };
}

type Decision = { base: Trip; direction: Direction; next: Trip; review: Review; error?: string };
/** Undo and redo of my own edits, with the shortcuts and the questions an older edit can raise. */
export function useRecovery(planner: Planner) {
  const {
    agenda,
    asking,
    disabled: busy,
    editingColors,
    edits,
    group,
    history: { history, finish },
    historyKey,
    labels,
    overlay,
    panels,
    persist,
    selected,
    setRecoveryFailed,
    setResult,
    trip,
  } = planner;
  const disabled =
    busy ||
    !!edits.drafts.length ||
    !!panels.active?.dirty ||
    group.active ||
    !!overlay ||
    !!asking ||
    editingColors ||
    agenda.review;
  const [decision, show] = useScoped<Decision | undefined>(historyKey, undefined);
  const [conflict, block] = useScoped<Direction | undefined>(historyKey, undefined);
  useEffect(() => {
    setRecoveryFailed(!!decision?.error);
  }, [setRecoveryFailed, decision?.error]);
  async function save(next: Trip, notice: string, base: Trip, shown: () => void) {
    await persist(next, false, base, {
      recovery: true,
      background: true,
      shown: () => {
        shown();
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
    show(undefined);
    try {
      await save(
        next,
        (direction === "Undo" ? "Undone" : "Redone") + " · " + label(direction),
        proposal.base,
        () => {
          finish(direction);
          requestAnimationFrame(() => {
            if (document.activeElement === document.body)
              document.querySelector<HTMLButtonElement>(".recovery button:enabled")?.focus();
          });
        },
      );
    } catch (e) {
      // The change to reverse was never saved, so there is nothing left to do.
      if (e instanceof EarlierEditError) return;
      if (e instanceof EditConflict || e instanceof CloudConflictError) block(direction);
      else show({ ...proposal, error: saveError(e) });
    }
  }
  function perform(direction: Direction) {
    const step = history[direction].at(-1);
    if (!step || disabled || decision || conflict) return;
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
  return { label, perform, commit, disabled, decision, show, conflict, block, finish };
}
export type RecoveryState = ReturnType<typeof useRecovery>;

/** Undo and Redo, as icons in the header or as rows in the phone's menu. */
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

/** What stops an undo: a booking or overlap to confirm, or somebody's newer edit. */
export function RecoveryDialogs({ recovery }: { recovery: RecoveryState }) {
  const { label, commit, disabled, decision, show, conflict, block, finish } = recovery;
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
