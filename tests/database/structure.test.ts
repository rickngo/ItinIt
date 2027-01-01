import { afterAll, beforeAll, expect, test } from "vitest";
import { database } from "../cloudFixture";

let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

test("every link between tables has an index, so that deleting what it points to stays fast", async () => {
  expect(await db.linksWithoutIndex()).toEqual([]);
});

test("a function does one thing, so that a migration never copies a long one to change a line", async () => {
  const long = (await db.functionTexts()).filter(({ text }) => text.trim().split("\n").length > 70);
  expect(long.map(({ name }) => name)).toEqual([]);
});

test("no two functions share a block of lines", async () => {
  const size = 6;
  const seen = new Map<string, string>();
  const repeated = new Set<string>();
  for (const { name, text } of await db.functionTexts()) {
    const lines = text.split("\n").flatMap((line) => line.trim() || []);
    for (let i = 0; i + size <= lines.length; i++) {
      const block = lines.slice(i, i + size).join("\n");
      const other = seen.get(block);
      if (other && other !== name) repeated.add(other + " and " + name);
      seen.set(block, name);
    }
  }
  expect([...repeated]).toEqual([]);
});

test("every private function is used", async () => {
  const functions = await db.functionTexts();
  const elsewhere = (await db.rulesAndTriggers()).join("\n");
  const unused = functions.filter(({ name }) => {
    const called = "itinit_private." + name + "(";
    const callers = functions.filter((other) => other.name !== name).map((other) => other.text);
    return !name.startsWith("itinit_") && ![elsewhere, ...callers].some((text) => text.includes(called));
  });
  expect(unused.map(({ name }) => name)).toEqual([]);
});

test("a function only promises a fixed answer when nothing it uses can change", async () => {
  expect(await db.brokenPromises()).toEqual([]);
});

test("comparing two databases notices a change to anything that matters", async () => {
  const changes = [
    "grant select on itinit_private.trips to anon",
    "alter type itinit_private.period add attribute note text",
    "alter domain itinit_private.version drop constraint version_check",
  ];
  let before = await db.fingerprint();
  for (const sql of changes) {
    await db.change(sql);
    const after = await db.fingerprint();
    expect(after, sql).not.toBe(before);
    before = after;
  }
});
