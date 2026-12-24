import { database } from "./cloudFixture";

/** One database for the whole run. Each test plans with its own made-up account. */
export default async function setup(run: { config?: { env?: { FIXTURE_PORT?: string } } }) {
  const db = await database();
  await db.upgrade();
  // Vitest gives each kind of test its own port, so that they can run at once.
  const port = run.config?.env?.FIXTURE_PORT;
  await db.listen(port ? Number(port) : undefined);
  return () => db.close();
}
