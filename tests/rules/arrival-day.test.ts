import { expect, test } from "vitest";
import { needsArrivalDay, withArrivalDay } from "../../components/transport/arrivalDay";
import { blankLeg, type LegDraft } from "../../components/transport/transportDraft";

const date = "2027-04-05";
const train = blankLeg({ name: "Train", type: "Train" }, date, "Asia/Tokyo");
const between = (depart: string, arrive: string, from = "Asia/Tokyo", to = from): LegDraft => {
  const leaving = { ...train, start: { date, time: depart, zone: from }, end: { date, time: "", zone: to } };
  return withArrivalDay(leaving, { ...leaving, end: { ...leaving.end, time: arrive } });
};

test.each([
  ["the same day", between("09:00", "12:00"), date, false],
  ["overnight", between("22:00", "06:00"), "2027-04-06", true],
  ["over the date line", between("00:30", "18:30", "Asia/Tokyo", "America/Los_Angeles"), "2027-04-04", true],
  [
    "the same date in another zone",
    between("17:00", "10:00", "Asia/Tokyo", "America/Vancouver"),
    date,
    false,
  ],
])("arriving %s sets the arrival day", (_, leg, day, asked) => {
  expect(leg.end.date).toBe(day);
  expect(needsArrivalDay(leg)).toBe(asked);
});

test("the arrival day goes back when the times fit one day again, and a chosen day stays", () => {
  const overnight = between("22:00", "06:00");
  expect(withArrivalDay(overnight, { ...overnight, end: { ...overnight.end, time: "23:00" } }).end.date).toBe(
    date,
  );
  const chosen = withArrivalDay(overnight, { ...overnight, end: { ...overnight.end, date: "2027-04-07" } });
  expect(chosen.end.date).toBe("2027-04-07");
  expect(withArrivalDay(chosen, { ...chosen, end: { ...chosen.end, time: "07:00" } }).end.date).toBe(
    "2027-04-07",
  );
});
