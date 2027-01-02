import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useActivityEdits } from "../../components/library/useActivityEdits";
import type { Trip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { waitFor } from "./app";

const [activity] = sampleTrip.activities;
const savedIn = (trip?: Trip) => trip?.activities.find(({ id }) => id === activity.id);

test("notes are saved while a region is still being typed, and the region once it is finished", async () => {
  const save = vi.fn((trip: Trip) => Promise.resolve(trip));
  const page = renderHook(({ trip }) => useActivityEdits(trip, false, save), {
    initialProps: { trip: sampleTrip },
  });
  act(() => page.result.current.change(activity, { activityNotes: "Bring cash" }));
  act(() => page.result.current.change(activity, { region: "Os" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const [first] = save.mock.calls[0]!;
  expect(savedIn(first)).toMatchObject({ notes: "Bring cash", region: activity.region });
  page.rerender({ trip: first });
  await waitFor(() => expect(page.result.current.draft(activity.id)?.changes).toEqual({ region: "Os" }));
  expect(page.result.current.values(savedIn(first)!).region).toBe("Os");

  act(() => page.result.current.change(savedIn(first)!, { region: "Osaka" }, true));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(savedIn(save.mock.calls[1]![0])).toMatchObject({ notes: "Bring cash", region: "Osaka" });
  await waitFor(() => expect(page.result.current.hasPending).toBe(false));
});
