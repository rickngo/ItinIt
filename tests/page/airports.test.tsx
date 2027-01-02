import { expect, test } from "vitest";
import { emptyTrip, timedLegs } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { idFor } from "../ids";
import { click, field, fill, noAddWindow, open, popup, read, screen, user } from "./app";

async function start() {
  await open(emptyTrip({ ...sampleTrip, id: idFor("airports"), title: "Airports" }));
  await click("Transport");
}

const suggestion = (name: RegExp) => screen.findByRole("option", { name });

test("an airport is found by its code, city or name, and gives the time zone", async () => {
  await start();
  await click("Add transport");
  await fill("From", "yvr");
  await user.click(await suggestion(/^YVR Vancouver/));
  expect((await field("From")).value).toBe("YVR");
  await click("Flight", await popup());
  expect((await field("From airport")).value).toBe("YVR");
  await fill("To airport", "Narita");
  expect(screen.queryByLabelText("Arrival time zone")).toBeNull();
  await suggestion(/^NRT Tokyo/);
  await user.keyboard("{Enter}");
  expect((await field("To airport")).value).toBe("NRT");
  await fill("Depart", "01:00");
  await fill("Arrive", "23:30");
  await user.keyboard("{Enter}");
  await noAddWindow();
  const [leg] = timedLegs(await read());
  expect(leg?.route).toEqual({ from: "YVR", to: "NRT" });
  expect([leg?.time.start.zone, leg?.time.end.zone]).toEqual(["America/Vancouver", "Asia/Tokyo"]);
});

test("an airport that isn’t in the list asks for its time zone once it is entered", async () => {
  await start();
  await click("Add transport");
  await click("Flight", await popup());
  await fill("From airport", "QQQ");
  expect(screen.queryByLabelText("Departure time zone")).toBeNull();
  await user.click(await field("To airport"));
  await field("Departure time zone");
});

test("a flight that would land before it leaves asks for the day it arrives", async () => {
  await start();
  await click("Add transport");
  await click("Flight", await popup());
  await fill("From airport", "YEG");
  await fill("To airport", "HND");
  await fill("Depart", "13:00");
  expect(screen.queryByLabelText("Arrival day")).toBeNull();
  await fill("Arrive", "15:30");
  await fill("Arrival day", "2027-04-06");
  await user.keyboard("{Enter}");
  await noAddWindow();
  expect(timedLegs(await read())).toHaveLength(1);
});
