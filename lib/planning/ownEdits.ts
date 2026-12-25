import { type Collection, collections, type Trip, validateTrip } from "../model";
import { tripDetailKeys } from "./clocks";
import { type RecordRow, changedRecords, sameRecord, stable } from "./records";

export type Edit = { base: Trip; next: Trip };

const version = (row: RecordRow) => stable({ ...row, revision: 0 });
const detailVersion = (trip: Trip, key: (typeof tripDetailKeys)[number]) => stable([key, trip[key]]);
const changedDetails = ({ base, next }: Edit) => tripDetailKeys.filter((key) => base[key] !== next[key]);

function changedRows({ base, next }: Edit) {
  return collections.flatMap((key) =>
    [...changedRecords<RecordRow>(base[key], next[key])].map((id) => ({
      key,
      id,
      before: (base[key] as RecordRow[]).find((row) => row.id === id),
      after: (next[key] as RecordRow[]).find((row) => row.id === id),
    })),
  );
}

export const sentVersions = (edit: Edit) => [
  ...changedDetails(edit).map((key) => detailVersion(edit.next, key)),
  ...changedRows(edit).flatMap(({ after }) => (after ? [version(after)] : [])),
];

const idsIn = (text: string) => [...text.matchAll(/"id":("[^"]+")/g)].map(([, id]) => id!);

/** Making the same edit twice gives new records other IDs, so those are left out. */
export function editName(edit: Edit) {
  const text = stable([
    changedDetails(edit).map((key) => [key, edit.base[key], edit.next[key]]),
    changedRows(edit).map(({ key, id, before, after }) => [
      key,
      { id },
      before,
      after && { ...after, revision: 0 },
    ]),
  ]);
  const known = new Set(idsIn(stable(edit.base)));
  const added = [...new Set(idsIn(text))].filter((id) => !known.has(id));
  return added.reduce((name, id, i) => name.replaceAll(id, '"new ' + i + '"'), text);
}

function onto(theirs: RecordRow, before: RecordRow, after: RecordRow): RecordRow {
  const [from, to] = [before, after].map((row) => new Map<string, unknown>(Object.entries(row)));
  const fields = new Set([...from!.keys(), ...to!.keys()]);
  fields.delete("revision");
  const mine = [...fields].filter((field) => stable(from!.get(field)) !== stable(to!.get(field)));
  return { ...theirs, ...Object.fromEntries(mine.map((field) => [field, to!.get(field)])) };
}

/** Starts an edit from the traveler’s own earlier edits. Whatever others changed still counts as a conflict. */
export function afterOwnEdits(
  { base, next }: Edit,
  latest: Trip,
  sent: ReadonlySet<string>,
): Edit | undefined {
  const edit = { base: structuredClone(base), next: structuredClone(next) };
  let followed = false;
  function follow(key: Collection, theirs: RecordRow) {
    const [before, after] = [edit.base, edit.next].map((trip) => trip[key] as RecordRow[]);
    const old = before!.findIndex((row) => row.id === theirs.id);
    if (!sent.has(version(theirs)) || (old >= 0 && sameRecord(before![old]!, theirs))) return;
    followed = true;
    const mine = after!.findIndex((row) => row.id === theirs.id);
    if (mine >= 0)
      after![mine] =
        old >= 0
          ? onto(theirs, before![old]!, after![mine]!)
          : { ...after![mine]!, revision: theirs.revision };
    else if (old < 0) after!.push(theirs);
    if (old >= 0) before![old] = theirs;
    else before!.push(theirs);
  }
  for (const key of tripDetailKeys) {
    if (base[key] === latest[key] || !sent.has(detailVersion(latest, key))) continue;
    followed = true;
    if (base[key] === next[key]) edit.next[key] = latest[key];
    edit.base[key] = latest[key];
  }
  for (const key of collections) for (const row of latest[key]) follow(key, row);
  if (!followed) return;
  try {
    validateTrip(edit.base);
    validateTrip(edit.next);
    return edit;
  } catch {
    return;
  }
}
