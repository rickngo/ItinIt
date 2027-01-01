import { afterAll, beforeAll, expect, test } from "vitest";
import { database } from "../cloudFixture";

// The Database workflow asks beta's real database the same after every migration.
const { REAL_DATABASE: real, REAL_DATABASE_KEY: key = "" } = process.env;
const port = 3168;
const url = real ?? "http://127.0.0.1:" + port;
let db: Awaited<ReturnType<typeof database>> | undefined;
beforeAll(async () => {
  if (real) return;
  db = await database();
  await db.listen(port);
});
afterAll(() => db?.close());

async function ask(name: string, args: object) {
  const answer = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const body = (await answer.json()) as { code?: string } | null;
  return [answer.status, body && body.code];
}

test("the made-up database answers a visitor like the real one", async () => {
  expect(await ask("itinit_read_link", { p_token: "nobody" })).toEqual([200, null]);
  expect(await ask("itinit_load_trips", {})).toEqual([401, "42501"]);
  expect(await ask("itinit_invitation", { p_token: "nobody" })).toEqual([200, null]);
  expect(await ask("itinit_join_trip", { p_token: "nobody" })).toEqual([401, "42501"]);
  expect(await ask("itinit_read_link", { p_token: "nobody", p_more: 1 })).toEqual([404, "PGRST202"]);
  expect(await ask("itinit_nothing", {})).toEqual([404, "PGRST202"]);
});
