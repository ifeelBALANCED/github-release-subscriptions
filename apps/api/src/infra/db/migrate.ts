import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PGlite } from "@electric-sql/pglite";
import { openPgliteFromUrl } from "./pglite-url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function migrateSchema(pglite: PGlite): Promise<void> {
  await pglite.exec(`
    CREATE TABLE IF NOT EXISTS _sql_migrations (
      id serial PRIMARY KEY,
      name text UNIQUE NOT NULL
    )
  `);

  const migrationsDir = path.join(__dirname, "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f: string) => f.endsWith(".sql"))
    .toSorted((a, b) => a.localeCompare(b));

  for (const name of files) {
    const existing = await pglite.sql`
      SELECT 1 FROM _sql_migrations WHERE name = ${name}
    `;
    if (existing.rows.length > 0) continue;

    const fullPath = path.join(migrationsDir, name);
    const content = fs.readFileSync(fullPath, "utf8");
    await pglite.exec(content);
    await pglite.sql`
      INSERT INTO _sql_migrations (name) VALUES (${name})
    `;
  }
}

export async function runMigrations(connectionString: string): Promise<void> {
  const pglite = openPgliteFromUrl(connectionString);
  await pglite.waitReady;
  try {
    await migrateSchema(pglite);
  } finally {
    await pglite.close();
  }
}
