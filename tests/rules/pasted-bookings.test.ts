import { expect, test } from "vitest";
import { bookingPrompt, readBookings } from "../../lib/bookingFormat";
import { airReply } from "../pastedReply";

const clean = readBookings(airReply);
const same = (reply: string) => expect(readBookings(reply)).toEqual(clean);
const labels = /^([a-z][^:\n]*):/gm;

test("reads stays and transport from a reply in the format", () => {
  expect(clean.cutOff).toBe(false);
  expect(clean.bookings).toHaveLength(3);
  expect(clean.bookings[0]).toMatchObject({
    kind: "transport",
    values: { kind: "Flight", "from airport code": "YEG", "departure time": "13:00", number: "AB 123" },
  });
  expect(clean.bookings[1]).toMatchObject({
    kind: "stay",
    values: { name: "Kamo Garden Hotel: East Wing", "checkout by": "11:00" },
  });
  expect(clean.bookings[0]!.values).not.toHaveProperty("seat");
});

test("ignores what an AI writes or changes around the format", () => {
  same(
    "Sure! Here are your bookings: a stay and a flight.\n\n```text\n" + airReply + "\n```\n\nNote: all set?",
  );
  same("Here you go:\n" + airReply + "\nLet me know if you need: anything else");
  same(airReply.replace(labels, "- **$1:**"));
  same(airReply.replace(labels, "* **$1**:"));
  same(airReply.replace(/\[(\w+)\]/g, "### \\[$1\\]").replace(/^/gm, "> "));
  same(airReply.replace(/^[a-z]/gm, (letter) => letter.toUpperCase()).replace(/\n+/g, "\r\n"));
  same("\ufeff" + airReply.replace(/: /g, ":\u00a0"));
  same(airReply.replace("seat:", "seat: Not provided").replace("until:", "until: N/A"));
  same(airReply.replace("13:00", "1:00 PM").replace("2027-04-05", "2027/04/05"));
});

test("reads only the reply when the prompt was copied with it", () => {
  expect(readBookings(bookingPrompt).bookings).toEqual([]);
  same(bookingPrompt + "(my PDF)\n\n" + airReply);
});

test("keeps what comes before the point where a reply was cut off, and says so", () => {
  const { bookings, cutOff } = readBookings(airReply.slice(0, airReply.indexOf("checkout date")));
  expect(cutOff).toBe(true);
  expect(bookings).toHaveLength(2);
  expect(bookings[1]!.values).toMatchObject({ "check-in date": "2027-04-07" });
});

test("leaves out only the values that can't be right", () => {
  const { bookings } = readBookings(
    airReply
      .replace("time: 15:30", "time: morning")
      .replace("2027-04-10", "2027-04-31")
      .replace("13:00", "25:00"),
  );
  expect(bookings[0]!.values).not.toHaveProperty("arrival time");
  expect(bookings[0]!.values).not.toHaveProperty("departure time");
  expect(bookings[0]!.values).toMatchObject({ number: "AB 123" });
  expect(bookings[1]!.values).not.toHaveProperty("checkout date");
});

test("finds nothing in any other text", () => {
  for (const text of ["", "Check-in: Apr 7", "I can’t read that PDF.", '{"stay":{"name":"x"}}'])
    expect(readBookings(text)).toEqual({ bookings: [], cutOff: false });
});
