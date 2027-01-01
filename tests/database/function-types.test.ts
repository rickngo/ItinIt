import { format, resolveConfig } from "prettier";
import { expect, test } from "vitest";
import { database } from "../cloudFixture";

const types: Record<string, string> = {
  uuid: "string",
  "uuid[]": "string[]",
  text: "string",
  integer: "number",
  boolean: "boolean",
  jsonb: "unknown",
};
/** What may be empty although it has to be sent, which Postgres can’t say: no photo, and nobody chosen. */
const mayBeNull = ["itinit_save_photo.p_photo", "itinit_change_traveler.p_traveler"];
const file = "lib/cloud/functions.ts";

test("TypeScript knows every function in the database and what it takes", async () => {
  const { parameters } = await database();
  const functions = Map.groupBy(await parameters(), ({ name }) => name);
  const lines = [...functions].map(([name, takes]) => {
    const fields = takes.flatMap(({ parameter, type, optional }) => {
      if (!parameter) return [];
      expect(types, type).toHaveProperty([type]);
      const nullable = (optional && type !== "jsonb") || mayBeNull.includes(name + "." + parameter);
      return [`${parameter}${optional ? "?" : ""}: ${types[type]}${nullable ? " | null" : ""};`];
    });
    return `${name}: ${fields.length ? `{ ${fields.join(" ")} }` : "Record<string, never>"};`;
  });
  const text = `/** Made from the migrations. After changing those, run \`npx vitest run function-types -u\`. */
export type DatabaseFunctions = { ${lines.join("\n")} };`;
  const options = await resolveConfig(file);
  await expect(await format(text, { ...options, filepath: file })).toMatchFileSnapshot("../../" + file);
});
