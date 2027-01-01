import { expect, test } from "vitest";
import { createSaveQueue, EarlierEditError } from "../../components/planner/saving/saveQueue";
import {
  type History,
  noHistory,
  recorded,
  skipped,
  taken,
} from "../../components/planner/saving/personalHistory";
import type { Trip } from "../../lib/model";
import { lisbon } from "../trips";

const saved = lisbon("Saved");
const named = (title: string): Trip => ({ ...saved, title });

/** A change that adds its name, and depends on the names in "needs". */
function change(name: string, shown: Trip, needs: string[] = []) {
  let answer = (_: "save" | "fail") => {};
  const held = new Promise<"save" | "fail">((resolve) => (answer = resolve));
  const replan = ({ title }: Trip) =>
    needs.every((need) => title.includes(need)) ? named(title + " " + name) : undefined;
  return {
    answer: (how: "save" | "fail") => answer(how),
    save: {
      id: saved.id,
      background: true,
      plan: replan(shown),
      replan,
      write: async (plan?: Trip) => {
        if ((await held) === "fail") throw Error(name + " failed");
        return plan?.title;
      },
    },
  };
}

function start() {
  const settled: string[] = [];
  const queue = createSaveQueue({
    begin: () => settled.push("begin"),
    latest: () => saved,
    settle: () => settled.push("settle"),
  });
  return { queue, settled, shown: () => queue.current(saved).title };
}

test("an unrelated change is saved when the one before it fails, and a related one isn't", async () => {
  const { queue, shown, settled } = start();
  const first = change("hotel", saved);
  const second = change("dinner", queue.current(saved));
  const runs = [queue.run(first.save)];
  const related = change("check-in", queue.current(saved), ["hotel"]);
  runs.push(queue.run(related.save));
  const later = { ...second.save, plan: second.save.replan(queue.current(saved)) };
  runs.push(queue.run(later));
  expect(shown()).toBe("Saved hotel check-in dinner");
  const results = Promise.allSettled(runs);
  first.answer("fail");
  await expect(runs[0]).rejects.toThrow("hotel failed");
  expect(shown()).toBe("Saved dinner");
  second.answer("save");
  const [, blocked, kept] = await results;
  expect(blocked).toMatchObject({ status: "rejected", reason: expect.any(EarlierEditError) as Error });
  expect(kept).toMatchObject({ value: "Saved dinner" });
  expect(queue.read()).toMatchObject({ ahead: {}, busy: false, pending: false });
  expect(settled.at(-1)).toBe("settle");
  expect(settled.filter((step) => step === "settle")).toHaveLength(1);
});

test("a change that says nothing about other trips goes back with the failed one before it", async () => {
  const { queue, shown } = start();
  const first = change("hotel", saved);
  const undo = { ...change("undo", saved).save, replan: undefined };
  const results = Promise.allSettled([queue.run(first.save), queue.run(undo)]);
  first.answer("fail");
  expect((await results)[1]).toMatchObject({ status: "rejected" });
  expect(shown()).toBe("Saved");
});

test("only one change at a time can hold up the page", async () => {
  const { queue } = start();
  const first = change("hotel", saved);
  const running = queue.run({ ...first.save, background: false, plan: undefined });
  expect(queue.read().busy).toBe(true);
  await expect(queue.run({ ...first.save, background: false })).rejects.toThrow("Please wait");
  first.answer("save");
  await running;
  expect(queue.read().busy).toBe(false);
});

const step = (label: string) => ({ before: saved, after: saved, label });
const labels = ({ Undo, Redo }: History) => [Undo.map((s) => s.label), Redo.map((s) => s.label)];

test("a step that isn't saved leaves Undo, and brings back what could be redone", () => {
  const a = recorded(noHistory, step("a"));
  const undone = taken(a.history, "Undo");
  expect(labels(undone.history)).toEqual([[], ["a"]]);
  const b = recorded(undone.history, step("b"));
  const c = recorded(b.history, step("c"));
  expect(labels(b.revert(b.history))).toEqual([[], ["a"]]);
  expect(labels(b.revert(c.history))).toEqual([["c"], []]);
  expect(labels(c.revert(b.revert(c.history)))).toEqual([[], ["a"]]);
  expect(labels(skipped(c.history, "Undo"))).toEqual([["b"], []]);
});

test("an Undo or Redo that isn't saved goes back to its place", () => {
  const a = recorded(noHistory, step("a")).history;
  const undone = taken(a, "Undo");
  expect(labels(undone.revert(undone.history))).toEqual([["a"], []]);
  const later = recorded(undone.history, step("b")).history;
  expect(labels(undone.revert(later))).toEqual([["a", "b"], []]);
  const redone = taken(undone.history, "Redo");
  expect(labels(redone.history)).toEqual([["a"], []]);
  expect(labels(redone.revert(redone.history))).toEqual([[], ["a"]]);
  expect(labels(redone.revert(recorded(redone.history, step("b")).history))).toEqual([["b"], []]);
});
