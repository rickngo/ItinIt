import { expect, test, vi } from "vitest";
import { click, dialog, fill, open, screen, waitFor } from "./app";

test.each(["dark", "light"])("a new device that is %s starts that way", async (mode) => {
  const real = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) =>
    query === "(prefers-color-scheme: dark)"
      ? Object.assign(new EventTarget() as MediaQueryList, { matches: mode === "dark" })
      : real(query),
  );
  await open();
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe(mode));
});

test("a trip offers somebody to switch to once it has several travelers", async () => {
  const pill = { name: /^Viewing itinerary/ };
  await open();
  await click("Manage travelers");
  expect(screen.queryByRole("button", { ...pill, hidden: true })).toBeNull();
  for (const name of ["Maya", "Emi"]) {
    await fill("Traveler name", name, await dialog());
    await click("Add traveler", await dialog());
  }
  await click("Save travelers", await dialog());
  await click("Confirm attendance");
  await screen.findByRole("button", { ...pill, hidden: true });
});
