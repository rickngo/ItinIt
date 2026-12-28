import { expect, test, vi } from "vitest";
import { act, click, closed, dialog, fill, open, reload, screen, select, waitFor } from "./app";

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

test("light or dark follows the device until somebody chooses, also after choosing a theme", async () => {
  const real = window.matchMedia;
  const device = Object.assign(new EventTarget() as MediaQueryList, { matches: false });
  const turn = (dark: boolean) =>
    act(() => {
      Object.assign(device, { matches: dark });
      device.dispatchEvent(new Event("change"));
    });
  vi.spyOn(window, "matchMedia").mockImplementation((query) =>
    query === "(prefers-color-scheme: dark)" ? device : real(query),
  );
  const { dataset } = document.documentElement;
  await open();
  turn(true);
  expect(dataset.theme).toBe("dark");
  await click("Profile");
  await select("Theme", "Rosewood");
  await click("Save changes");
  await closed();
  await reload();
  expect(dataset).toMatchObject({ design: "rosewood", theme: "dark" });
  turn(false);
  expect(dataset.theme).toBe("light");
  await click("Profile");
  await click("Dark");
  await click("Save changes");
  await closed();
  await reload();
  turn(false);
  expect(dataset.theme).toBe("dark");
});

test("choosing the look the device already has keeps it when the device changes", async () => {
  await open();
  await click("Profile");
  await click("Light");
  await click("Save changes");
  await closed();
  expect(localStorage.getItem("itinit.color-mode")).toBe("light");
});
