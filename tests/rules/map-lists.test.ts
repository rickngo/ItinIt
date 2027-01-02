import { expect, test } from "vitest";
import { typeOfPlace } from "../../lib/mapLists/placeType";
import { readList, readMapLists } from "../../lib/mapLists/readLists";
import { mapListZip, placeIds, wantToGo } from "../mapListFile";

const file = (bytes: BlobPart, name: string) => new File([bytes], name);

test("a list keeps names, notes, exact places and dropped pins", () => {
  expect(readList(wantToGo)).toMatchObject([
    { name: "Phantasialand", notes: 'Go early, "before 9"\nBring snacks', placeId: placeIds.phantasialand },
    { name: "Blue Door", notes: "Olive liked it", placeId: placeIds.cafe },
    { name: "Riverside Inn", notes: "", placeId: placeIds.inn },
    { name: "Dropped pin", address: "35.0037, 135.7751", placeId: undefined },
  ]);
});

test("a list is read in any language, with a description, older columns and a missing name", () => {
  const link = "https://www.google.com/maps/place/Caf%C3%A9+Nord/data=!4m2!3m1!1s0x1:0x2";
  const text = `\uFEFFUnsere Reise\n\nTitel,Notiz,URL,Kommentar\n,,${link},\nCafé Nord,Nochmal,${link},\n`;
  expect(readList(text)).toMatchObject([{ name: "Café Nord", notes: "", placeId: placeIds.cafe }]);
  expect(readList(`Title,Note,URL\nOld tower,High,https://maps.google.com/?cid=12\n`)).toMatchObject([
    { name: "Old tower", notes: "High", placeId: undefined },
  ]);
  expect(readList(`Title,Note,URL\nBad,,https://www.google.com/maps/place/%E0%A4%A/\n`)).toMatchObject([
    { name: "Bad" },
  ]);
});

test("a zip and a single list both open, and lists without places are left out", async () => {
  const zip = mapListZip({ "Want to go": wantToGo, Empty: "Title,Note,URL\n" });
  const lists = await readMapLists(file(zip.slice().buffer, "takeout.zip"));
  expect(lists.map(({ name, places }) => [name, places.length])).toEqual([["Want to go", 4]]);
  expect(await readMapLists(file(wantToGo, "Japan.csv"))).toMatchObject([{ name: "Japan" }]);
  expect(await readMapLists(file("nothing here", "notes.csv"))).toEqual([]);
});

test.each([
  ["Riverside", ["hotel", "restaurant", "lodging"], "stay", "Hotel"],
  ["Kamo", ["lodging", "point_of_interest"], "stay", ""],
  ["Kamo Hostel", ["lodging"], "stay", "Guesthouse"],
  ["Blue Door", ["cafe", "food"], "food", "Café"],
  ["Ichi Ramen", ["restaurant", "food"], "food", "Ramen"],
  ["Ichi", ["thai_restaurant", "restaurant"], "food", ""],
  ["City Museum", ["museum", "cafe"], "activity", "Museum"],
  ["Old tower", ["tourist_attraction"], "activity", "Sightseeing"],
  ["Pen shop", ["store", "point_of_interest"], "activity", "Shopping"],
  ["Somewhere", ["point_of_interest"], "activity", ""],
  ["Hotel Kamo", undefined, "stay", "Hotel"],
  ["Ichi Ramen", undefined, "food", "Ramen"],
  ["Somewhere", undefined, "activity", ""],
])("%s with %j is %s %s", (name, types, category, subcategory) => {
  expect(typeOfPlace(name, types)).toEqual({ category, subcategory });
});
