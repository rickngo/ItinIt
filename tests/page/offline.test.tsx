import { expect, test, vi } from "vitest";
import { readOffline } from "../../lib/offline";
import { open, person, reload, waitFor } from "./app";

test("a device that is full keeps no copy, rather than an older one", async () => {
  await open();
  await waitFor(() => expect(readOffline()?.cloudTrip.trip.title).toBe(person.trip!.title));
  const keep = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  await reload();
  await waitFor(() => expect(readOffline()).toBeNull());
  keep.mockRestore();
});
