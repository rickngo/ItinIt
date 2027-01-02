import { expect, test } from "vitest";
import { arrange, dayLines } from "../../components/map/arrange";
import { choiceOfArea } from "../../components/library/areaChoice";
import { areaOf, withName } from "../../components/map/chosenPlace";
import { colorsOfDays, dayPins, type Pin } from "../../components/map/pins";
import { agendaItems } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";

const days = ["2027-04-05", "2027-04-06"];
const pins = (shown = days) => dayPins(sampleTrip, agendaItems(sampleTrip), shown, colorsOfDays(days), {});
const at = (x: number, y: number, pin: Pin) => ({ pin, at: { x, y } });

test("stops are numbered by time within their day, and what is inside a parent activity has its number and a letter", () => {
  const first = pins(["2027-04-05"]).filter(({ kind }) => kind === "stop");
  expect(first.map(({ number, name }) => `${number} ${name}`)).toEqual([
    "1 Morning coffee",
    "2 Kiyomizu-dera",
    "3 Lunch at Nishiki Market",
    "4 Explore Gion",
    "4a Walk through Gion",
  ]);
});

test("each day has its own color, a stay shows once, and transport isn't on the map", () => {
  const all = pins();
  expect(new Set(all.filter(({ kind }) => kind === "stop").map(({ color }) => color)).size).toBe(2);
  expect(all.filter(({ kind }) => kind === "stay").map(({ name }) => name)).toEqual(["Hana House"]);
  expect(all.some(({ look }) => look === "transport")).toBe(false);
});

test("only what isn't planned at all is an idea", () => {
  const ideas = pins(["2027-04-05"]).filter(({ kind }) => kind === "idea");
  expect(ideas.map(({ name }) => name)).toContain("Kyoto Railway Museum");
  expect(ideas.map(({ name }) => name)).not.toContain("Fushimi Inari hike");
});

test("pins at one spot move apart, and one line joins the stops of each day", () => {
  const stops = pins().filter(({ kind }) => kind === "stop");
  const arranged = arrange(stops.map((pin) => at(100, 100, pin)));
  for (const [i, a] of arranged.entries())
    for (const b of arranged.slice(i + 1))
      expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y)).toBeGreaterThan(14);
  expect(arranged.every(({ true: { x, y } }) => x === 100 && y === 100)).toBe(true);
  expect(dayLines(arranged).map(({ day }) => day)).toEqual(days);
});

test("a name that would cover another is left out", () => {
  const [a, b] = pins();
  const far = arrange([at(0, 0, a!), at(900, 0, b!)]);
  expect(far.every(({ label }) => label)).toBe(true);
  const crowd = Array.from({ length: 30 }, (_, i) => at(i * 3, 0, { ...a!, id: (a!.id + i) as Pin["id"] }));
  expect(arrange(crowd).some(({ label }) => !label)).toBe(true);
});

test("every kind of pin has its name beside it when there is room, and stops come first", () => {
  const [stop, stay, idea] = ["stop", "stay", "idea"].map((kind) => pins().find((pin) => pin.kind === kind)!);
  const named = (...placed: Parameters<typeof arrange>[0]) =>
    arrange(placed).flatMap(({ pin, label }) => (label ? pin.kind : []));
  expect(named(at(0, 0, stop!), at(900, 0, stay!), at(0, 900, idea!))).toEqual(["stop", "stay", "idea"]);
  const ideas = Array.from({ length: 30 }, (_, i) =>
    at(i * 3, 0, { ...idea!, id: (idea!.id + i) as Pin["id"] }),
  );
  const crowd = named(...ideas, at(45, 0, stop!));
  expect(crowd).toContain("stop");
  expect(crowd.length).toBeLessThan(31);
});

test("a chosen place fills in an area only where the traveler has none", () => {
  const place = { region: "Kyoto", subRegion: "Gion" };
  expect(areaOf(place, {})).toEqual(place);
  expect(areaOf(place, { region: "kyoto" })).toEqual({ subRegion: "Gion" });
  expect(areaOf(place, { region: "Kyoto", subRegion: "Sakyo" })).toEqual({});
  expect(areaOf(place, { region: "Osaka" })).toEqual({});
});

test("a chosen address offers Google's area only when it differs, also after choosing again", () => {
  const entered = { region: "Kyoto", subRegion: "Arashiyama" };
  const ukyo = { region: "Kyoto", subRegion: "Ukyo Ward" };
  const osaka = { region: "Osaka", subRegion: "" };
  const first = choiceOfArea(ukyo, entered);
  expect(first).toMatchObject({ yours: entered, googles: ukyo, offered: true });
  expect(choiceOfArea(osaka, ukyo, first)).toMatchObject({ yours: entered, googles: osaka, offered: true });
  expect(choiceOfArea(ukyo, osaka, first)).toMatchObject({ yours: osaka, googles: ukyo });
  for (const found of [{}, { region: "Kyoto", subRegion: "" }, { region: "kyoto", subRegion: "arashiyama" }])
    expect(choiceOfArea(found, entered)).toMatchObject({ yours: entered, offered: false });
  const empty = { region: "", subRegion: "" };
  const filled = choiceOfArea(ukyo, empty);
  expect(filled).toMatchObject({ yours: ukyo, offered: false });
  expect(choiceOfArea(osaka, ukyo, filled)).toMatchObject({ yours: osaka, offered: false });
});

test("clearing the name of a chosen place lets go of the place", () => {
  const draft = { title: "Soba", placeId: "soba", location: "3 River Street" } as Parameters<
    typeof withName
  >[0];
  expect(withName(draft, "Soba!")).toMatchObject({ placeId: "soba", location: "3 River Street" });
  expect(withName(draft, "")).toMatchObject({ placeId: undefined, location: "" });
});
