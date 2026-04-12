import { PGlite } from "@electric-sql/pglite";

export function openPgliteFromUrl(databaseUrl: string): PGlite {
  const u = databaseUrl.trim();

  if (u === ":memory:" || /^memory:\/\//i.test(u) || u.toLowerCase() === "memory") {
    return new PGlite("memory://");
  }

  if (u.startsWith("pglite://")) {
    const rest = u.slice("pglite://".length);
    if (!rest || rest === "/") {
      return new PGlite("memory://");
    }
    return new PGlite(rest);
  }

  if (u.startsWith("postgres://") || u.startsWith("postgresql://")) {
    throw new Error(
      "DATABASE_URL uses postgres:// but the app uses @electric-sql/pglite. " +
        "Use memory:// for ephemeral storage or a filesystem path for persistent data.",
    );
  }

  return new PGlite(u);
}
