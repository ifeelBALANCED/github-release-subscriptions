import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { migrateSchema } from "./migrate";
import { SubscriptionRepository } from "./repository";
import * as schema from "./schema";

async function makeRepo() {
  const pglite = new PGlite("memory://");
  await pglite.waitReady;
  await migrateSchema(pglite);
  const db = drizzle(pglite, { schema });
  const repos = new SubscriptionRepository(db);
  return { repos, db, pglite };
}

async function seedSubscription(repos: SubscriptionRepository) {
  const r = await repos.upsertRepository({ owner: "t", name: "r", fullName: "t/r" });
  const s = await repos.createActiveSubscription({ repositoryId: r.id, email: "x@y.com" });
  return { subscriptionId: s.id };
}

describe("tryCreateDelivery concurrency", () => {
  let repos: SubscriptionRepository;
  let db: Awaited<ReturnType<typeof makeRepo>>["db"];
  let pglite: PGlite;
  let subscriptionId: string;

  beforeEach(async () => {
    const ctx = await makeRepo();
    repos = ctx.repos;
    db = ctx.db;
    pglite = ctx.pglite;
    ({ subscriptionId } = await seedSubscription(repos));
  });

  it("fresh tag, two concurrent workers: exactly one wins", async () => {
    const input = {
      subscriptionId,
      releaseTag: "v1.0.0",
      releaseUrl: null,
      releaseHtmlUrl: null,
      releaseName: null,
    };

    const [a, b] = await Promise.all([
      repos.tryCreateDelivery(input),
      repos.tryCreateDelivery(input),
    ]);
    const winners = [a, b].filter((x) => x.created);
    const losers = [a, b].filter((x) => !x.created);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(winners[0]?.deliveryId).toBeTruthy();
    expect(losers[0]?.deliveryId).toBeNull();

    await pglite.close();
  });

  it("fresh claim (<5min): retries skip to avoid double send", async () => {
    const input = {
      subscriptionId,
      releaseTag: "v2.0.0",
      releaseUrl: null,
      releaseHtmlUrl: null,
      releaseName: null,
    };

    const first = await repos.tryCreateDelivery(input);
    expect(first.created).toBe(true);

    await repos.markDeliveryFailed(first.deliveryId!, "smtp dead");

    const [c, d] = await Promise.all([
      repos.tryCreateDelivery(input),
      repos.tryCreateDelivery(input),
    ]);
    expect(c.created).toBe(false);
    expect(d.created).toBe(false);

    await pglite.close();
  });

  it("stale claim (>5min): exactly one worker reclaims", async () => {
    const input = {
      subscriptionId,
      releaseTag: "v3.0.0",
      releaseUrl: null,
      releaseHtmlUrl: null,
      releaseName: null,
    };

    const first = await repos.tryCreateDelivery(input);
    await db.execute(
      sql`UPDATE deliveries SET claimed_at = now() - interval '10 minutes' WHERE id = ${first.deliveryId}`,
    );

    const [c, d] = await Promise.all([
      repos.tryCreateDelivery(input),
      repos.tryCreateDelivery(input),
    ]);
    const winners = [c, d].filter((x) => x.created);
    expect(winners).toHaveLength(1);
    expect(winners[0]?.deliveryId).toBe(first.deliveryId);

    await pglite.close();
  });

  it("already sent: retries skip", async () => {
    const input = {
      subscriptionId,
      releaseTag: "v4.0.0",
      releaseUrl: null,
      releaseHtmlUrl: null,
      releaseName: null,
    };

    const first = await repos.tryCreateDelivery(input);
    await repos.markDeliverySent(first.deliveryId!);

    const retry = await repos.tryCreateDelivery(input);
    expect(retry.created).toBe(false);
    expect(retry.deliveryId).toBeNull();

    await pglite.close();
  });
});
