import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Place } from "./model";
import { ranked } from "./ranked";
import { sure } from "./sure";

export function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’ʻ‘]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\bst(?= )/g, "saint");
}

async function read() {
  const file = await readFile(join(process.cwd(), "lib/data/places.txt"), "utf8");
  const [zones, ...rows] = file.trimEnd().split("\n");
  const fields = rows.map((row) => row.split("\t"));
  const keys = fields.map((row) => sure(row[3]));
  const texts = fields.map((row, i) => keys[i] + " " + sure(row[4]));
  return { zones: sure(zones).split(","), rows, keys, texts };
}

let list: ReturnType<typeof read> | undefined;

function places() {
  return (list ??= read().catch((e: unknown) => {
    list = undefined;
    throw e;
  }));
}

export async function findPlaces(query: string): Promise<Place[]> {
  const wanted = fold(query);
  if (!wanted) return [];
  const { zones, rows, keys, texts } = await places();
  const found = ranked(texts.length, (i) => {
    if (keys[i] === wanted || texts[i] === wanted) return i / 10;
    if (sure(texts[i]).startsWith(wanted)) return i;
    return sure(keys[i]).includes(" " + wanted) ? i * 10 : undefined;
  });
  return found.map((i) => {
    const [name, area, own] = sure(rows[i]).split("\t");
    return {
      name: sure(name),
      area: sure(area),
      zones: sure(own)
        .split(",")
        .map((zone) => sure(zones[Number(zone)])),
    };
  });
}
