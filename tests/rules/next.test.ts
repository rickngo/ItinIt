import { expect, test } from "vitest";
import { upNext } from "../../components/phone/upNext";
import { agendaItems } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";

const at = (day: string, time: string) => {
  const { current, later, tonight, wait } = upNext(agendaItems(sampleTrip), { day, time });
  return { current: current?.title, later: later.map((visit) => visit.title), tonight: tonight?.title, wait };
};

test("what comes next follows the clock, until nothing is left of the day", () => {
  expect(at("2027-04-05", "10:30")).toEqual({
    current: "Kiyomizu-dera",
    later: ["Lunch at Nishiki Market", "Explore Gion", "Walk through Gion"],
    tonight: "Hana House",
    wait: 120,
  });
  expect(at("2027-04-05", "16:00").current).toBe("Walk through Gion");
  expect(at("2027-04-05", "17:30").current).toBe("Explore Gion");
  expect(at("2027-04-05", "18:00")).toEqual({
    current: undefined,
    later: [],
    tonight: "Hana House",
    wait: undefined,
  });
});

test("the day of checkout has no stay tonight", () => {
  expect(at("2027-04-10", "09:00")).toMatchObject({ later: ["Train to the airport"], tonight: undefined });
});
