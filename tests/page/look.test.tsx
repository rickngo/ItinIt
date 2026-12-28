import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { uid } from "../cloudFixture";
import {
  button,
  card,
  click,
  closed,
  dialog,
  field,
  fill,
  intercept,
  open,
  person,
  read,
  reload,
  says,
  screen,
  select,
  tick,
  user,
  within,
} from "./app";

const html = document.documentElement;
const accent = async () =>
  (await card(sampleTrip.startDate, "Kiyomizu-dera"))
    .closest<HTMLElement>("[style*='--ag-accent']")!
    .style.getPropertyValue("--ag-accent");
const art = () => document.querySelector(".trip-art");

test("theme, light and illustration are personal and leave the trip as it is", async () => {
  await open();
  const before = await read();
  expect(html.dataset.design).toBe("daybreak");
  expect(art()).not.toBeNull();
  await click("Profile");
  await select("Theme", "Rosewood");
  await click("Dark");
  await tick("Trip illustration");
  await click("Save changes");
  await closed();
  await reload();
  expect(html.dataset).toMatchObject({ design: "rosewood", theme: "dark" });
  expect(art()).toBeNull();
  expect(await read()).toEqual(before);
  await click("Profile");
  await select("Theme", "Daybreak");
  expect((await field("Trip illustration")).checked).toBe(false);
});

test("a look shows at once, and closing without saving puts the old one back", async () => {
  await open();
  for (const leave of ["Cancel", "Close dialog", "Escape"]) {
    await click("Profile");
    expect(await button("Save changes")).toHaveProperty("disabled", true);
    await select("Theme", "Calm (accessible)");
    await click("Dark");
    expect(html.dataset).toMatchObject({ design: "calm", theme: "dark" });
    if (leave === "Escape") await user.keyboard("{Escape}");
    else await click(leave);
    await closed();
    expect(html.dataset).toMatchObject({ design: "daybreak", theme: "light" });
  }
  await reload();
  expect(html.dataset).toMatchObject({ design: "daybreak", theme: "light" });
});

test("a look that can't be saved stays chosen, and can be tried again", async () => {
  await open();
  await click("Profile");
  intercept((path) => {
    if (!path.endsWith("/itinit_save_settings")) return;
    intercept();
    return Promise.reject(new TypeError("Failed to fetch"));
  });
  await select("Theme", "Rosewood");
  await click("Save changes");
  await says(() => within(screen.getByRole("dialog", { name: "Profile" })).queryByRole("alert"), /./);
  expect((await field("Theme")).value).toBe("rosewood");
  expect(html.dataset.design).toBe("rosewood");
  await click("Save changes");
  await closed();
  await reload();
  expect(html.dataset.design).toBe("rosewood");
});

test("a category keeps the color chosen in the Legend, on this device and in every theme", async () => {
  await open();
  await click("Legend");
  const legend = await dialog("Legend");
  expect(
    within(legend)
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual(["Activity", "Food & drink", "Stay", "Transport"]);
  await click("Category colors", legend);
  await fill("Activity", "#c44267", await dialog("Category colors"));
  await click("Save colors");
  await click("Close dialog", await dialog("Legend"));
  await closed();
  expect(await accent()).toBe("#c44267");
  await click("Profile");
  await select("Theme", "Explorer");
  await click("Save changes");
  await closed();
  await reload();
  expect(await accent()).toBe("#c44267");
  expect(localStorage.getItem(`itinit.colors.${uid(person.n)}.${person.id}`)).toContain("#c44267");
  await button("Legend");
});
