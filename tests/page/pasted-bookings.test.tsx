import { expect, test, vi } from "vitest";
import { emptyTrip, transportLeg, type Trip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { airReply, flight, placeToStay, reply, stay, train, transport } from "../pastedReply";
import {
  button,
  click,
  dialog,
  failNextSave,
  field,
  fill,
  focused,
  noAddWindow,
  me,
  open,
  popup,
  read,
  says,
  screen,
  tick,
  user,
  waitFor,
  within,
} from "./app";
import { idFor, traveler } from "../ids";

function trip(timeZone = "America/Edmonton"): Trip {
  const t = emptyTrip({ ...sampleTrip, id: idFor("pasted"), title: "Pasted trip", timeZone });
  t.travelers = [traveler(t, "Olive", me)];
  return t;
}
const alert = async () => (await within(await popup()).findByRole("alert")).textContent;
const rows = async () => within(await popup()).findAllByRole("listitem");
const legsOf = (t: Trip) => t.transport.map((j) => j.legs.map((leg) => transportLeg(t, leg)));

async function start(t = trip(), section = "Transport", plus = "Add transport") {
  await open(t);
  await click(section);
  await click(plus);
  await click("Paste booking", await popup());
}
async function review(text: string) {
  await fill("2. Paste its reply", text);
  await click("Review bookings");
}

test("one reply adds flights, trains and stays as booked, each in its own time zone", async () => {
  await start();
  await review(airReply);
  expect(await rows()).toHaveLength(3);
  await click("Add 3 bookings");
  await noAddWindow();
  const saved = await read();
  const [[plane], [rail]] = legsOf(saved);
  expect(plane).toMatchObject({
    route: { from: "YEG", to: "HND" },
    service: "AB 123",
    departure: { instant: "2027-04-05T19:00:00Z", zone: "America/Edmonton" },
    arrival: { instant: "2027-04-06T06:30:00Z", zone: "Asia/Tokyo" },
    booking: { reference: "K7M2QX" },
  });
  expect(rail).toMatchObject({
    route: { from: "Tokyo Station", to: "Kyoto Station" },
    departure: { instant: "2027-04-07T00:00:00Z", zone: "Asia/Tokyo" },
  });
  expect(saved.stays).toMatchObject([
    { checkIn: "2027-04-07", checkOut: "2027-04-10", bookings: [{ reference: "5521904" }] },
  ]);
  expect(saved.activities).toMatchObject([
    {
      name: "Kamo Garden Hotel: East Wing",
      subcategory: "Hotel",
      address: "12 Riverside, Kyoto",
      policyIn: "15:00",
      policyOut: "11:00",
    },
  ]);
  await click("Undo");
  await user.click(await within(await dialog()).findByRole("checkbox"));
  await click("Undo change", await dialog());
  await waitFor(async () => expect((await read()).stays).toEqual([]));
  expect((await read()).transport).toEqual([]);
});

test("a missing detail stays empty, and adding goes to it first", async () => {
  await start();
  await review(reply(transport({ ...flight, "arrival time": "" }), stay(placeToStay)));
  await says(async () => (await rows())[0]!, /No arrival time/);
  await click("Add 2 bookings");
  await focused(await field("Arrive"));
  expect(await alert()).toBe("Enter the arrival time.");
  await fill("Arrive", "15:30");
  await click("Done");
  expect((await rows())[0]!.textContent).not.toMatch("No arrival time");
  await click("Add 2 bookings");
  await waitFor(async () => expect((await read()).transport).toHaveLength(1));
});

test("a reply without bookings or cut off says so, and keeps the text", async () => {
  await start();
  await click("Review bookings");
  expect(await alert()).toMatch("Paste your AI’s reply first.");
  await review("I can see your hotel! Want tips?");
  expect(await alert()).toMatch("No bookings found.");
  expect((await field("2. Paste its reply")).value).toMatch("Want tips?");
  await review(airReply.slice(0, airReply.indexOf("[stay]")));
  expect(await alert()).toMatch("The reply stops early.");
  expect(await rows()).toHaveLength(1);
});

test("an unknown place asks for its time zone, and Done keeps the one shown", async () => {
  await start();
  const nowhere = {
    ...train,
    from: "Old pier",
    "from city": "",
    to: "New pier",
    "to city": "Nowhereville, Japan",
  };
  await review(reply(transport(nowhere)));
  await says(async () => (await rows())[0]!, /Check time zone/);
  await click(/^Old pier → New pier/, await popup());
  await fill("Departure time zone", "Asia/Tokyo");
  await fill("Arrival time zone", "Asia/Tokyo");
  await click("Done");
  expect((await rows())[0]!.textContent).not.toMatch("Check time zone");
  await click("Add 1 booking");
  await waitFor(async () => expect((await read()).transport).toHaveLength(1));
  expect((await read()).transport[0]!.legs[0]).toMatchObject({
    time: { start: { instant: "2027-04-07T00:00:00Z", zone: "Asia/Tokyo" } },
  });
  expect((await read()).transport[0]!.legs[0]!.zoneAssumed).toBeUndefined();
});

test("legs that connect are saved together, and a leg left out separates the rest", async () => {
  await start();
  const first = {
    ...flight,
    to: "Vancouver",
    "to airport code": "YVR",
    "arrival date": "2027-04-05",
    "arrival time": "13:40",
  };
  const second = {
    ...flight,
    "from airport code": "YVR",
    "departure time": "15:00",
    "arrival time": "17:10",
    connects: "yes",
  };
  await review(reply(transport(first), transport(second), transport({ ...train, connects: "" })));
  const [, connected, apart] = await rows();
  expect(connected.textContent).toContain("Connects · 1h 20m in YVR");
  expect(apart.textContent).not.toContain("Connects");
  await click("Add 3 bookings");
  await waitFor(async () => expect((await read()).transport).toHaveLength(2));
  expect((await read()).transport.map((j) => j.legs.length).sort()).toEqual([1, 2]);
});

test("what is already in the trip starts unticked, and can still be added", async () => {
  await start(trip(), "Stays", "Add stay");
  await review(reply(stay(placeToStay)));
  await click("Add 1 booking");
  await waitFor(async () => expect((await read()).stays).toHaveLength(1));
  await click("Add stay");
  await click("Paste booking", await popup());
  expect((await field("2. Paste its reply")).value).toBe("");
  await review(airReply);
  await says(async () => (await rows())[1]!, /Already in your trip/);
  await button("Add 2 bookings");
  await tick("Add Kamo Garden Hotel: East Wing");
  await click("Add 3 bookings");
  await waitFor(async () => expect((await read()).stays).toHaveLength(2));
  expect((await read()).activities).toHaveLength(1);
});

test("going back or closing keeps the form behind it and what was pasted", async () => {
  await open(trip());
  await click("Transport");
  await click("Add transport");
  await click("Flight", await popup());
  await fill("From airport", "YEG");
  await click("Paste booking", await popup());
  await fill("2. Paste its reply", airReply);
  await click("Add transport", await popup());
  expect((await field("From airport")).value).toBe("YEG");
  await click("Paste booking", await popup());
  expect((await field("2. Paste its reply")).value).toBe(airReply);
  await click("Review bookings");
  await rows();
  await user.keyboard("{Escape}");
  await button("Resume");
});

test("a failed save offers Retry and keeps what was pasted", async () => {
  await start();
  await review(airReply);
  failNextSave("Down");
  await click("Add 3 bookings");
  await click("Retry");
  await waitFor(async () => expect((await read()).transport).toHaveLength(2));
  expect((await read()).stays).toHaveLength(1);
});

test("an overlap is named, and Adjust time returns to that booking", async () => {
  await start(sampleTrip);
  const early = { ...train, "departure date": "2027-04-05", "arrival date": "2027-04-05" };
  await review(reply(stay({ ...placeToStay, "check-in date": "2027-04-05" }), transport(early)));
  await click("Add 2 bookings");
  await click("Adjust time", await dialog());
  await fill("Depart", "18:15");
  await fill("Arrive", "20:30");
  await click("Done");
  await click("Add 2 bookings");
  await waitFor(async () => expect((await read()).transport).toHaveLength(sampleTrip.transport.length + 1));
});

test("the prompt is copied with one press", async () => {
  await start();
  const write = vi.spyOn(navigator.clipboard, "writeText");
  await click("Copy prompt");
  await screen.findByText("Copied");
  expect(write.mock.calls[0]![0]).toMatch("ITINIT BOOKINGS 1");
});
