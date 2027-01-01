import { expect, test } from "vitest";
import { rpc } from "../cloudFixture";
import { sleepingApart } from "../trips";
import {
  button,
  click,
  failNextSave,
  fireEvent,
  noPanel,
  open,
  panel,
  person,
  popup,
  press,
  read,
  reload,
  says,
  screen,
  user,
  viewAs,
  visitLink,
  waitFor,
  within,
} from "./app";
import { idFor } from "../ids";

const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map(
      (cell) =>
        within(cell)
          .queryByRole("img", { name: /Alex|Maya|Sam/ })
          ?.getAttribute("aria-label") ?? "",
    );
const rowOf = (name: RegExp) => screen.findByRole("row", { name });
const names = () => document.querySelector(".expanding-names:popover-open");
const stayRow = (day: string) => document.querySelector<HTMLElement>(`[data-ag-overnight="${day}"]`)!;
async function everyoneOn(page: "Stays" | "Transport") {
  await open(sleepingApart());
  await viewAs("Everyone");
  await click(page);
}

test("everyone’s stays show who sleeps where, by place or by night, and remember which", async () => {
  await everyoneOn("Stays");
  await screen.findByRole("button", { name: "Viewing itinerary: Everyone" });
  expect(cells(await rowOf(/^Shared House/))).toEqual(["Alex, Maya, Sam", "", "", "", ""]);
  expect(cells(await rowOf(/^Quiet Guesthouse/))).toEqual(["", ...Array<string>(4).fill("Alex, Maya")]);
  expect(cells(await rowOf(/^Solo Hotel/))).toEqual(["", "Sam", "Sam", "", ""]);
  expect(cells(await rowOf(/^No stay yet/))).toEqual(["", "", "", "Sam", "Sam"]);

  await click("By night");
  const nights = await screen.findByRole("group", { name: "Nights" });
  const together = await button(/^Shared House · Apr 5/, nights);
  expect(within(together).queryByRole("img", { name: /Alex/ })).toBeNull();
  within(await button(/^Solo Hotel · Apr 6/, nights)).getByRole("img", { name: "Sam" });
  await reload();
  await viewAs("Everyone");
  await click("Stays");
  expect((await button("By night")).getAttribute("aria-pressed")).toBe("true");

  await viewAs("Sam");
  await waitFor(() => expect(screen.queryByRole("button", { name: "By night" })).toBeNull());
});

test("a gap in everyone’s stays is filled for the people without one", async () => {
  await everyoneOn("Stays");
  await click(/^Add stay for Sam · Apr 8/);
  await click(/^No stay needed this night/, await popup());
  await click(/^Add stay for Sam · Apr 9/);
  await click(/^Solo Hotel/, await popup());
  failNextSave("Not saved");
  await click("Add stay", await popup());
  await says(async () => within(await panel()).findByRole("alert"), "Not saved");
  await click("Add stay", await panel());
  await noPanel();
  const trip = await read();
  expect(trip.nightOverrides).toMatchObject([
    { day: "2027-04-08", travelerId: idFor("Sam"), status: "No stay needed" },
  ]);
  expect(trip.stays.find((stay) => stay.checkIn === "2027-04-09")?.travelerIds).toEqual([idFor("Sam")]);
  await click(/^No stay needed for Sam · Apr 8/);
});

test("everyone’s transport shows who is on it, in a table or in a list", async () => {
  await everyoneOn("Transport");
  expect(cells(await rowOf(/^Kyoto → Nara/))).toEqual(["Alex, Maya, Sam"]);
  expect(cells(await rowOf(/^Nara → Uji/))).toEqual(["Alex, Maya"]);
  await click("List view");
  const list = await screen.findByRole("list", { name: "Transport" });
  expect(within(await button(/^Kyoto → Nara/, list)).queryByRole("img", { name: /Alex/ })).toBeNull();
  within(await button(/^Nara → Uji/, list)).getByRole("img", { name: "Alex, Maya" });
  await click(/^Nara → Uji/, list);
  await panel();
  await viewAs("Sam");
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Nara → Uji/ })).toBeNull());
});

test("a stay for some of the group counts them on the calendar and opens their names", async () => {
  await open(sleepingApart());
  const own = within(stayRow("2027-04-06")).getByRole("button", { name: "Check in Quiet Guesthouse" });
  expect(own.textContent).toContain("2");
  expect(own.getAttribute("aria-description")).toContain("Alex, Maya");
  expect(stayRow("2027-04-05").textContent).toBe("Shared House");
  await viewAs("Everyone");
  const gap = await within(stayRow("2027-04-08")).findByRole("button", { name: "No stay yet" });
  await user.hover(gap);
  await says(names, "No stay yetSSam");
  await user.unhover(gap);
  await waitFor(() => expect(names()).toBeNull());
  const guesthouse = within(stayRow("2027-04-08")).getByRole("button", { name: "Quiet Guesthouse" });
  await press(guesthouse, "{Enter}");
  await says(names, "Quiet GuesthouseAAlexMMaya");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(names()).toBeNull());
  await screen.findByRole("button", { name: "Viewing itinerary: Everyone" });
  fireEvent.click(gap);
  await says(names, "No stay yetSSam");
});

test("the view link says neither who nor how many", async () => {
  await open(sleepingApart());
  await visitLink((await rpc(person.n, "change_view_link", person.id, "create"))!);
  await screen.findAllByText("Quiet Guesthouse");
  expect(document.querySelector("[data-people], .ag-people-count")).toBeNull();
  expect(document.body.textContent).not.toMatch(/Maya|Sam/);
});
