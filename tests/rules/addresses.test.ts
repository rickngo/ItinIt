import { expect, test } from "vitest";
import { placeAt } from "../../lib/address";

test("an address names a trip and one of its sections", () => {
  expect(placeAt("/trips/a%2Fb/stays")).toEqual({ trip: "a/b", section: "hotel" });
  expect(placeAt("/trips/x/")).toEqual({ trip: "x", section: "agenda" });
  for (const path of ["/", "/trips/", "/trips/x/money", "/trips/%E0/stays", "/share/x"])
    expect(placeAt(path)).toBeUndefined();
});
