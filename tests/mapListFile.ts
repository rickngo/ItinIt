import { strToU8, zipSync } from "fflate";

export const place = (name: string, numbers: string) =>
  `https://www.google.com/maps/place/${encodeURIComponent(name)}/data=!4m2!3m1!1s${numbers}`;
export const numbers = {
  phantasialand: "0x47bf18127c90d325:0xbb5eddf05d0565f",
  cafe: "0x1:0x2",
  inn: "0x3:0x4",
};
export const placeIds = {
  phantasialand: "ChIJJdOQfBIYv0cRX1bQBd_ttQs",
  cafe: "ChIJAQAAAAAAAAARAgAAAAAAAAA",
  inn: "ChIJAwAAAAAAAAARBAAAAAAAAAA",
};
export const wantToGo = [
  "Title,Note,URL,Tags,Comment",
  ",,,,",
  `Phantasialand,"Go early, ""before 9""\nBring snacks",${place("Phantasialand", numbers.phantasialand)},,`,
  `Blue Door,,${place("Blue Door", numbers.cafe)},,Olive liked it`,
  `Riverside Inn,,${place("Riverside Inn", numbers.inn)},,`,
  `Dropped pin,,"https://www.google.com/maps/search/35.0037,135.7751",,`,
].join("\r\n");
const shoes = "Title,Note,URL,Comment\nRed shoes,,https://shop.example/maps/place/shoes,\n";

export const mapListZip = (lists: Record<string, string> = { "Want to go": wantToGo }) =>
  zipSync({
    "Takeout/archive_browser.html": strToU8("<html></html>"),
    "Takeout/Saved/Shoes.csv": strToU8(shoes),
    ...Object.fromEntries(
      Object.entries(lists).map(([name, text]) => [`Takeout/Saved/${name}.csv`, strToU8(text)]),
    ),
  });
