import { database } from "./cloudFixture";

export default async function setup(run: { config?: { env?: { FIXTURE_PORT?: string } } }) {
  const db = await database();
  await db.upgrade();
  const port = run.config?.env?.FIXTURE_PORT;
  await db.listen(port ? Number(port) : undefined);
  return () => db.close();
}
