import { editableItems } from "../trips";
import { expect, test } from "vitest";
import { changeReview } from "../../components/selection/changeReview";
import { agendaItems, itineraryNames } from "../../lib/model";
import { databaseMessage } from "../../lib/cloud/errors";
import { applyItem, keepMine } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { idFor } from "../ids";

const plan = (title: string) => editableItems(sampleTrip).find((item) => item.title.startsWith(title))!;
const coffee = plan("Morning coffee");

test("keeping one version leaves everything else the other person changed", () => {
  const theirs = applyItem(applyItem(sampleTrip, { ...coffee, time: "08:30", endTime: "09:30" }), {
    ...plan("Kiyomizu"),
    notes: "Bring cash",
  });
  const mine = keepMine(sampleTrip, applyItem(sampleTrip, { ...coffee, notes: "By the window" }), theirs);
  const after = agendaItems(mine);
  expect(after.find((i) => i.id === coffee.id)).toMatchObject({ time: "08:00", notes: "By the window" });
  expect(after.find((i) => i.title.startsWith("Kiyomizu"))!.notes).toBe("Bring cash");
  expect(theirs.visits.find((v) => v.id === coffee.id)!.revision).toBe(
    mine.visits.find((v) => v.id === coffee.id)!.revision,
  );
});

test("a review of changes calls people by the names on the calendar", () => {
  const group = structuredClone(sampleTrip);
  group.travelers = ["Kai", "Mia"].map((name) => ({
    id: idFor("traveler-" + name),
    tripId: group.id,
    revision: 1,
    name,
  }));
  const labels = itineraryNames(group, [{ id: idFor("traveler-Kai"), name: "Olive", initial: "T" }]);
  const next = structuredClone(group);
  next.visits.find((v) => v.id === coffee.id)!.notes = "By the window";
  expect(changeReview(group, next, labels).rows.join()).toContain("Olive, Mia");
  next.stays = [];
  expect(changeReview(group, next, labels).nights.join()).toMatch(/^Olive · /);
});

test("only the trip rules' own reasons reach the traveler", () => {
  expect(databaseMessage({ code: "42501", message: "Unlink this traveler first" })).toBe(
    "Unlink this traveler first",
  );
  expect(databaseMessage({ code: "XX000", message: "connection slots are reserved" })).toMatch(
    /^Something went wrong/,
  );
  expect(databaseMessage({ message: "JWT expired" })).toMatch(/^Something went wrong/);
});
