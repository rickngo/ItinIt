import { expect, test } from "vitest";
import { subcategories } from "../../components/ui/marks/itemIcons";
import { subcategoryChoices, typedSubcategory } from "../../components/library/subcategoryChoices";
import { sampleTrip } from "../../lib/sampleTrip";
import { suggestedStay, suggestedType } from "../../lib/suggestedType";

const type = (name: string) => {
  const { category, subcategory } = suggestedType(name);
  return `${category} ${subcategory}`.trim();
};

test.each([
  ["Ichiran Ramen", "food Ramen"],
  ["Coffee shop", "food Café"],
  ["National museum", "activity Museum"],
  ["Kimono experience", "activity Experience"],
  ["Ramen at the museum", "food Ramen"],
  ["CAFÉ", "food Café"],
  ["Kiyomizu-dera", "activity"],
  ["Barcelona", "activity"],
  ["", "activity"],
])("%s is suggested as %s", (name, expected) => expect(type(name)).toBe(expected));

test("only types that can be picked are suggested", () => {
  const names =
    "Museum Temple Garden Hike Beach Mall Pottery Concert Spa Golf Ramen Coffee Gelato Bar Market".split(" ");
  const suggested = names.map((name) => suggestedType(name));
  for (const { category, subcategory } of suggested) {
    expect(subcategories[category]).toContain(subcategory);
  }
  expect(new Set(suggested.map((type) => type.subcategory)).size).toBe(names.length);
});

test("the name of a place to stay suggests its type, and never one for an activity", () => {
  const types = Object.fromEntries(
    ["Kamo Riverside Inn", "Harbor hostel", "Apartment by the museum", "Lake campsite", "Ramen House"].map(
      (name) => [name, suggestedStay(name)],
    ),
  );
  expect(types).toEqual({
    "Kamo Riverside Inn": "Hotel",
    "Harbor hostel": "Guesthouse",
    "Apartment by the museum": "Apartment",
    "Lake campsite": "Camping",
    "Ramen House": "",
  });
  expect(suggestedType("Hotel bar")).toEqual({ category: "food", subcategory: "Bar" });
});

test("a subcategory somebody added comes after the usual ones, for its category only", () => {
  const [first, second] = sampleTrip.activities.filter((a) => a.kind === "food");
  const activities = [
    { ...first!, subcategory: "Okonomiyaki" },
    { ...second!, subcategory: "okonomiyaki" },
  ];
  expect(subcategoryChoices({ activities }, "food")).toEqual([...subcategories.food, "Okonomiyaki"]);
  expect(subcategoryChoices({ activities }, "activity")).toEqual(subcategories.activity);
});

test("typing the name of a subcategory that exists chooses that one", () => {
  const choices = [...subcategories.food, "Okonomiyaki"];
  const typed = ["ramen", " OKONOMIYAKI ", "general", " Fondue "].map((name) =>
    typedSubcategory(name, choices),
  );
  expect(typed).toEqual(["Ramen", "Okonomiyaki", "", "Fondue"]);
});
