import { database } from "./cloudFixture";

// One database for the whole run. Each test plans with its own made-up account.
export default async function setup() {
  const db = await database();
  await db.upgrade();
  await db.listen();
  return () => db.close();
}
