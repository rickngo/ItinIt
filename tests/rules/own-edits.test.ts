import { expect, test } from "vitest";
import type { Trip } from "../../lib/model";
import { afterOwnEdits, applyItem, editName, mergeEdit, moveEntry, sentVersions } from "../../lib/planning";
import { blankItem } from "../../components/ui/items";
import { sampleTrip } from "../../lib/sampleTrip";

const coffee = sampleTrip.visits[0]!.id;
const noted = (trip: Trip, notes: string) => {
  const next = structuredClone(trip);
  next.visits.find((v) => v.id === coffee)!.notes = notes;
  return next;
};
const visit = (trip: Trip) => trip.visits.find((v) => v.id === coffee)!;
const moved = moveEntry(sampleTrip, coffee, { date: "2027-04-09", time: "20:00" });
const sent = new Set(sentVersions({ base: sampleTrip, next: moved }));

test("an edit follows the traveler’s own earlier one, and both survive", () => {
  const latest = mergeEdit(sampleTrip, moved, sampleTrip);
  const edit = { base: sampleTrip, next: noted(sampleTrip, "By the window") };
  expect(() => mergeEdit(edit.base, edit.next, latest)).toThrow(/Someone else changed/);
  const own = afterOwnEdits(edit, latest, sent)!;
  const saved = visit(mergeEdit(own.base, own.next, latest));
  expect(saved.notes).toBe("By the window");
  expect(saved.time).toEqual(visit(moved).time);
});

test("a friend’s change is never taken for the traveler’s own", () => {
  const theirs = mergeEdit(sampleTrip, noted(sampleTrip, "From a friend"), sampleTrip);
  expect(afterOwnEdits({ base: sampleTrip, next: moved }, theirs, sent)).toBeUndefined();
  const both = noted(mergeEdit(sampleTrip, moved, sampleTrip), "From a friend");
  expect(afterOwnEdits({ base: sampleTrip, next: moved }, both, sent)).toBeUndefined();
});

test("a friend’s change beside the traveler’s own still counts as a conflict", () => {
  const [, other] = sampleTrip.visits;
  const mine = mergeEdit(sampleTrip, moved, sampleTrip);
  const latest = structuredClone(mine);
  latest.visits.find((v) => v.id === other!.id)!.notes = "From a friend";
  const next = noted(sampleTrip, "By the window");
  next.visits.find((v) => v.id === other!.id)!.notes = "From me";
  const own = afterOwnEdits({ base: sampleTrip, next }, latest, sent)!;
  expect(() => mergeEdit(own.base, own.next, latest)).toThrow(/Someone else changed/);
});

test("the same addition has one name each time, and another addition has its own", () => {
  const add = (title: string) => ({
    base: sampleTrip,
    next: applyItem(sampleTrip, {
      ...blankItem("2027-04-08", "20:00", "activity"),
      title,
      region: "Uji hills",
    }),
  });
  expect(editName(add("Lantern shop"))).toBe(editName(add("Lantern shop")));
  expect(editName(add("Lantern shop"))).not.toBe(editName(add("Lantern shops")));
});

test("trip details have a name of their own, and follow the traveler’s own earlier ones", () => {
  const titled = (title: string) => ({ base: sampleTrip, next: { ...sampleTrip, title } });
  expect(editName(titled("Spring trip"))).not.toBe(editName(titled("Kyoto with friends")));
  const latest = titled("Spring trip").next;
  const own = afterOwnEdits(
    titled("Kyoto with friends"),
    latest,
    new Set(sentVersions(titled("Spring trip"))),
  )!;
  expect(mergeEdit(own.base, own.next, latest).title).toBe("Kyoto with friends");
  expect(afterOwnEdits(titled("Kyoto with friends"), latest, new Set())).toBeUndefined();
});
