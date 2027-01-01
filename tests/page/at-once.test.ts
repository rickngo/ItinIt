import { expect, test } from "vitest";
import { type CloudTrip, saveCloudTrip } from "../../lib/cloud";
import { newRow } from "../../lib/model";
import { saveMode } from "../../lib/planning";
import { row } from "../cloudFixture";
import { createFor } from "../person";
import { lisbon } from "../trips";
import { person, signIn } from "./app";

test("people who each add a way to travel at once are all saved, one on top of the other", async () => {
  await signIn();
  await createFor(person, lisbon("Together"));
  const known: CloudTrip = await row(person.n, person.id);
  const names = Array.from({ length: 10 }, (_, i) => "Ferry " + i);
  await Promise.all(
    names.map((name) => {
      const next = saveMode(known.trip, { ...newRow(known.trip), name, type: "Ferry" });
      return saveCloudTrip({ base: known.trip, next }, known);
    }),
  );
  const saved = await row(person.n, person.id);
  expect(saved.trip.modes.map((mode) => mode.name).sort()).toEqual(names);
  expect(saved.revision).toBe(known.revision + names.length);
});
