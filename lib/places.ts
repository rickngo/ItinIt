/** Finding a place and its time zone by name. The list is large, so it stays on the server. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Place } from "./model";

const LIMIT = 8;

/** Letters and numbers only, so that "st johns" finds "St. John’s". */
function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’ʻ‘]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\bst(?= )/g, "saint");
}

/** Every place, best known first. `keys` holds the folded name, and `texts` that name with its country. */
async function read() {
  const file = await readFile(join(process.cwd(), "lib/data/places.txt"), "utf8");
  const [zones, ...rows] = file.trimEnd().split("\n");
  const keys = rows.map((row) => fold(row.slice(0, row.indexOf("\t"))));
  const texts = rows.map((row, i) => keys[i] + " " + fold(row.split("\t")[1]!));
  return { zones: zones!.split(","), rows, keys, texts };
}

let list: ReturnType<typeof read> | undefined;

/** The best matches. A well-known place comes first, and more so the closer it is to what was typed. */
export async function findPlaces(query: string): Promise<Place[]> {
  const wanted = fold(query);
  if (!wanted) return [];
  list ??= read();
  const { zones, rows, keys, texts } = await list;
  const found: [rank: number, index: number][] = [];
  for (let i = 0; i < texts.length; i++) {
    if (keys[i] === wanted || texts[i] === wanted) found.push([i / 10, i]);
    else if (texts[i]!.startsWith(wanted)) found.push([i, i]);
    else if (keys[i]!.includes(" " + wanted)) found.push([i * 10, i]);
  }
  found.sort(([a], [b]) => a - b);
  return found.slice(0, LIMIT).map(([, i]) => {
    const [name, area, own] = rows[i]!.split("\t");
    return { name: name!, area: area!, zones: own!.split(",").map((zone) => zones[Number(zone)]!) };
  });
}
