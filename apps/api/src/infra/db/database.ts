import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import type { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";
import { migrateSchema } from "./migrate";
import { openPgliteFromUrl } from "./pglite-url";

export type AppDatabase = PgliteDatabase<typeof schema>;

export async function createDatabase(connectionString: string): Promise<{
  db: AppDatabase;
  pglite: PGlite;
}> {
  const pglite = openPgliteFromUrl(connectionString);
  await pglite.waitReady;

  await migrateSchema(pglite);

  const db = drizzle(pglite, { schema });
  return { db, pglite };
}

export { schema };
