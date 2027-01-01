import { afterAll, beforeAll, expect, test } from "vitest";
import { decodeTrip, validateTrip } from "../../lib/model";
import { database } from "../cloudFixture";
import { everyDetail } from "../everyDetail";
import { me } from "../ids";

const owner = 5;
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Path = (string | number)[];
type Change = { name: string; trip: Json };

const missing: unique symbol = Symbol("missing");
/** With a character that Postgres can’t keep, or half of an emoji. */
const brokenText = ["a\u0000b", "a\ud83d"];
const wrongKind: (Json | typeof missing)[] = [missing, null, "", " ", "nobody", 7, ...brokenText];

const daysAway = (value: string) =>
  [-400, -2, -1, 1, 2, 400].map((days) => new Date(Date.parse(value) + days * 86_400_000).toISOString());

function otherText(value: string, used: Json[]): Json[] {
  if (/^\d{4}-\d\d-\d\d$/.test(value))
    return ["2027-02-30", "2027-4-3", "0000-01-01", ...daysAway(value).map((d) => d.slice(0, 10))];
  if (/T.*Z$/.test(value))
    return [
      value.replace("Z", "+09:00"),
      "0000-01-01T10:00:00Z",
      ...daysAway(value).map((d) => d.replace(".000", "")),
    ];
  if (/^\d\d:\d\d$/.test(value)) return ["24:00", "7:00", "10:00:30"];
  if (/^https?:/.test(value)) return ["ftp://x.test", "https://", "https://a b", "http://localhost:3"];
  if (/^[A-Z][a-z]+\/[A-Z]/.test(value)) return ["UTC", "America/New_York", "Mars/Base", "EST5EDT", "ABC3"];
  return used;
}

function otherValues(value: Json, used: Json[]): (Json | typeof missing)[] {
  if (Array.isArray(value)) return [missing, null, [], value.slice(1), [...value, ...value.slice(0, 1)]];
  if (typeof value === "string") return [...wrongKind, ...otherText(value, used)];
  if (typeof value === "number") return [missing, null, 0, -1, value + 0.5, 1440, 3e9];
  if (typeof value === "boolean") return [missing, null, !value, "yes"];
  return [missing, null, {}];
}

const isId = (key: string) => /^id$|Ids?$/.test(key);

/** The values of details with the same name, and for a reference one record of each kind. */
function usedValues(trip: { [key: string]: Json }) {
  const used = new Map<string, Set<Json>>();
  const note = (key: string, value: Json) => used.set(key, (used.get(key) ?? new Set()).add(value));
  function visit(key: string, value: Json) {
    if (Array.isArray(value)) value.forEach((entry) => visit(key, entry));
    else if (value && typeof value === "object")
      Object.entries(value).forEach(([name, inner]) => visit(name, inner));
    else if (!isId(key)) note(key, value);
  }
  visit("", trip);
  for (const list of Object.values(trip))
    if (Array.isArray(list)) for (const record of list) note("id", (record as { id: string }).id);
  return (key: string) => [...(used.get(isId(key) ? "id" : key) ?? [])];
}

function withValue(trip: Json, path: Path, value: Json | typeof missing) {
  const next = structuredClone(trip);
  const last = path.at(-1)!;
  const parent = path.slice(0, -1).reduce<Json>((at, step) => (at as Record<string, Json>)[step]!, next);
  if (value !== missing) (parent as Record<string, Json>)[last] = value;
  else if (Array.isArray(parent)) parent.splice(Number(last), 1);
  else delete (parent as Record<string, Json>)[last];
  return next;
}

/** The trip with one detail at a time left out or changed. Each value is tried once for the same detail. */
function* changesOf(trip: { [key: string]: Json }): Generator<Change> {
  const used = usedValues(trip);
  const tried = new Set<string>();
  function* visit(value: Json, path: Path): Generator<Change> {
    const key = String(path.findLast((step) => typeof step === "string"));
    for (const other of path.length ? otherValues(value, used(key)) : []) {
      if (JSON.stringify(other) === JSON.stringify(value)) continue;
      const shown = other === missing ? "left out" : JSON.stringify(other);
      const kind = path.filter((step) => typeof step === "string").join(".") + " " + shown;
      if (tried.has(kind)) continue;
      tried.add(kind);
      yield { name: path.join(".") + ": " + shown, trip: withValue(trip, path, other) };
    }
    if (value && typeof value === "object")
      for (const [step, inner] of Object.entries(value))
        yield* visit(inner, [...path, Array.isArray(value) ? Number(step) : step]);
  }
  yield* visit(trip, []);
}

function orRefused<T>(read: () => T) {
  try {
    return read();
  } catch {
    return undefined;
  }
}

test("the database takes what the app takes, and the app opens all that the database takes", async () => {
  const full = JSON.parse(JSON.stringify(everyDetail()));
  const differences: string[] = [];
  let taken = 0;
  for (const { name, trip } of changesOf(full)) {
    const sent = orRefused(() => validateTrip(structuredClone(trip)));
    const saved = await db.trial(owner, "create_trip", sent ?? trip, me).catch(() => undefined);
    if (sent && !saved) differences.push("Only the app takes " + name);
    if (saved && !orRefused(() => decodeTrip(saved.trip)))
      differences.push("Only the database takes " + name);
    if (sent && saved) taken++;
  }
  expect(differences).toEqual([]);
  expect(taken).toBeGreaterThan(100);
}, 180_000);
