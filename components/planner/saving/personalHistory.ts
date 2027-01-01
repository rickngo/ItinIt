import type { PersonalEdit } from "@/lib/planning";
import { lastOf } from "@/lib/sure";

export type Direction = "Undo" | "Redo";
/** With what could be redone before it, which comes back when the edit isn't saved after all. */
type Step = PersonalEdit & { id: number; redo: Step[] };
export type History = Record<Direction, Step[]>;
type Changed = { history: History; revert: (now: History) => History };

export const noHistory: History = { Undo: [], Redo: [] };
const opposite = { Undo: "Redo", Redo: "Undo" } as const;
const without = (steps: Step[], id: number) => steps.filter((step) => step.id !== id);

let steps = 0;

export function recorded(history: History, edit: PersonalEdit): Changed {
  const step: Step = { ...edit, id: ++steps, redo: history.Redo };
  return {
    history: { Undo: [...history.Undo, step], Redo: [] },
    revert: (now) => {
      const at = now.Undo.findIndex(({ id }) => id === step.id);
      const mine = now.Undo[at];
      const next = now.Undo[at + 1];
      if (!mine) return now;
      if (!next) return { Undo: without(now.Undo, step.id), Redo: mine.redo };
      return { ...now, Undo: without(now.Undo.with(at + 1, { ...next, redo: mine.redo }), step.id) };
    },
  };
}

/** Moves the last step to the other side, turned around. */
export function taken(history: History, direction: Direction): Changed {
  const step = lastOf(history[direction]);
  const other = opposite[direction];
  const back: Step = { ...step, id: ++steps, before: step.after, after: step.before };
  const place = history[direction].length - 1;
  return {
    history: {
      ...history,
      [direction]: history[direction].slice(0, -1),
      [other]: [...history[other], back],
    },
    revert: (now) => ({
      ...now,
      [direction]:
        direction === "Undo" || now.Undo.at(-1)?.id === back.id
          ? now[direction].toSpliced(place, 0, step)
          : now[direction],
      [other]: without(now[other], back.id),
    }),
  };
}

export const skipped = (history: History, direction: Direction): History => ({
  ...history,
  [direction]: history[direction].slice(0, -1),
});
