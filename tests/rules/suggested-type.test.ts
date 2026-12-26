import { expect, test } from "vitest";
import { subcategories } from "../../components/ui/marks/itemIcons";
import { suggestedType } from "../../lib/suggestedType";

const type = (name: string) => {
  const { category, subcategory } = suggestedType(name);
  return `${category} ${subcategory}`.trim();
};

test.each([
  ["Ichiran Ramen", "food Restaurant"],
  ["Coffee shop", "food Café"],
  ["National museum", "activity Museum"],
  ["Ramen at the museum", "food Restaurant"],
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
