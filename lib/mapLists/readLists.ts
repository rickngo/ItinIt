import { unzipSync } from "fflate";
import { newId } from "../model";
import { readCsv } from "./csv";
import { readPlaceLink } from "./placeLink";

export type ListedPlace = { id: string; name: string; notes: string; placeId?: string; address?: string };
export type MapList = { name: string; places: ListedPlace[] };

const largestFile = 200_000_000;
const largestList = 20_000_000;

const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;
const isLink = (cell: string) => /^https?:\/\//.test(cell);

export function readList(text: string): ListedPlace[] {
  const places = readCsv(text).flatMap((cells): ListedPlace[] => {
    const at = cells.findIndex(isLink);
    const linked = readPlaceLink(cells[at] ?? "");
    const name = (at > 0 && cells[0]?.trim()) || linked?.name || linked?.address;
    if (!linked || !name) return [];
    const notes = [at > 1 ? cells[1] : "", cells.at(-1) === cells[at] ? "" : cells.at(-1)];
    return [
      {
        id: newId(),
        name,
        notes: notes
          .map((note) => note?.trim())
          .filter(Boolean)
          .join("\n"),
        placeId: linked.placeId,
        address: linked.address,
      },
    ];
  });
  const first = new Map(places.toReversed().map((place) => [place.placeId ?? place.id, place.id]));
  return places.filter((place) => first.get(place.placeId ?? place.id) === place.id);
}

const nameOf = (path: string) => path.replace(/^.*\//, "").replace(/\.csv$/i, "");

function listsIn(name: string, bytes: Uint8Array): [string, Uint8Array][] {
  if (!isZip(bytes)) return [[name, bytes]];
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => /\.csv$/i.test(name) && originalSize < largestList,
  });
  return Object.entries(files);
}

export async function readMapLists(file: File): Promise<MapList[]> {
  if (file.size > largestFile) return [];
  const bytes = new Uint8Array(await file.arrayBuffer());
  return listsIn(file.name, bytes)
    .map(([path, list]) => ({ name: nameOf(path), places: readList(new TextDecoder().decode(list)) }))
    .filter(({ places }) => places.length)
    .sort((a, b) => a.name.localeCompare(b.name));
}
