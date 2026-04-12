import { and, eq, inArray, sql } from "drizzle-orm";
import type { GitHubRepositoryRef } from "../../domain/index";
import type { AppDatabase } from "./database";
import { deliveries, repositories, subscriptions } from "./schema";

export type SubscriptionWithRepository = {
  id: string;
  email: string;
  repository: string;
  status: "active" | "cancelled";
  createdAt: Date;
};

export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type RepositoryRow = typeof repositories.$inferSelect;

export class SubscriptionRepository {
  constructor(private readonly db: AppDatabase) {}

  async findRepositoryByFullName(fullName: string): Promise<RepositoryRow | null> {
    const rows = await this.db
      .select()
      .from(repositories)
      .where(eq(repositories.fullName, fullName))
      .limit(1);
    return rows[0] ?? null;
  }

  async upsertRepository(ref: GitHubRepositoryRef): Promise<RepositoryRow> {
    const inserted = await this.db
      .insert(repositories)
      .values({
        owner: ref.owner,
        name: ref.name,
        fullName: ref.fullName,
      })
      .onConflictDoUpdate({
        target: repositories.fullName,
        set: {
          owner: ref.owner,
          name: ref.name,
          updatedAt: sql`now()`,
        },
      })
      .returning();

    const row = inserted[0];
    if (!row) {
      throw new Error("Failed to upsert repository");
    }
    return row;
  }

  async createActiveSubscription(input: {
    repositoryId: string;
    email: string;
  }): Promise<SubscriptionRow> {
    const inserted = await this.db
      .insert(subscriptions)
      .values({
        repositoryId: input.repositoryId,
        email: input.email.toLowerCase(),
        status: "active",
      })
      .returning();

    const row = inserted[0];
    if (!row) {
      throw new Error("Failed to create subscription");
    }
    return row;
  }

  async findActiveSubscriptionByRepoAndEmail(
    repositoryId: string,
    email: string,
  ): Promise<SubscriptionRow | null> {
    const rows = await this.db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.repositoryId, repositoryId),
          eq(subscriptions.email, email.toLowerCase()),
          eq(subscriptions.status, "active"),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async getSubscriptionById(id: string): Promise<SubscriptionRow | null> {
    const rows = await this.db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async cancelSubscription(id: string): Promise<boolean> {
    const updated = await this.db
      .update(subscriptions)
      .set({ status: "cancelled", updatedAt: sql`now()` })
      .where(eq(subscriptions.id, id))
      .returning({ id: subscriptions.id });
    return updated.length > 0;
  }

  async listRepositoriesWithActiveSubscriptions(): Promise<RepositoryRow[]> {
    const ids = await this.db
      .selectDistinct({ repositoryId: subscriptions.repositoryId })
      .from(subscriptions)
      .where(eq(subscriptions.status, "active"));

    const idList = ids.map((r) => r.repositoryId);
    if (idList.length === 0) {
      return [];
    }
    return this.db.select().from(repositories).where(inArray(repositories.id, idList));
  }

  async listActiveSubscriptionsForRepository(repositoryId: string): Promise<SubscriptionRow[]> {
    return this.db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.repositoryId, repositoryId), eq(subscriptions.status, "active")));
  }

  async updateRepositoryScanMetadata(
    repositoryId: string,
    input: {
      lastCheckedAt: Date;
      lastSeenTag?: string | null;
    },
  ): Promise<void> {
    await this.db
      .update(repositories)
      .set({
        lastCheckedAt: input.lastCheckedAt,
        ...(input.lastSeenTag === undefined ? {} : { lastSeenTag: input.lastSeenTag }),
        updatedAt: sql`now()`,
      })
      .where(eq(repositories.id, repositoryId));
  }

  async tryCreateDelivery(input: {
    subscriptionId: string;
    releaseTag: string;
    releaseUrl: string | null;
    releaseHtmlUrl: string | null;
    releaseName: string | null;
  }): Promise<{
    created: boolean;
    deliveryId: string | null;
  }> {
    const inserted = await this.db
      .insert(deliveries)
      .values({
        subscriptionId: input.subscriptionId,
        releaseTag: input.releaseTag,
        releaseUrl: input.releaseUrl,
        releaseHtmlUrl: input.releaseHtmlUrl,
        releaseName: input.releaseName,
        claimedAt: sql`now()`,
      })
      .onConflictDoNothing({
        target: [deliveries.subscriptionId, deliveries.releaseTag],
      })
      .returning({ id: deliveries.id });

    if (inserted.length > 0) {
      return { created: true, deliveryId: inserted[0]?.id ?? null };
    }

    const claimed = await this.db
      .update(deliveries)
      .set({ claimedAt: sql`now()` })
      .where(
        and(
          eq(deliveries.subscriptionId, input.subscriptionId),
          eq(deliveries.releaseTag, input.releaseTag),
          sql`${deliveries.sentAt} IS NULL`,
          sql`(${deliveries.claimedAt} IS NULL OR ${deliveries.claimedAt} < now() - interval '5 minutes')`,
        ),
      )
      .returning({ id: deliveries.id });

    if (claimed.length > 0) {
      return { created: true, deliveryId: claimed[0]!.id };
    }
    return { created: false, deliveryId: null };
  }

  async markDeliverySent(deliveryId: string): Promise<void> {
    await this.db
      .update(deliveries)
      .set({ sentAt: sql`now()`, sendError: null })
      .where(eq(deliveries.id, deliveryId));
  }

  async markDeliveryFailed(deliveryId: string, error: string): Promise<void> {
    await this.db.update(deliveries).set({ sendError: error }).where(eq(deliveries.id, deliveryId));
  }

  async listActiveSubscriptionsByEmail(email: string): Promise<SubscriptionWithRepository[]> {
    const rows = await this.db
      .select({
        id: subscriptions.id,
        email: subscriptions.email,
        fullName: repositories.fullName,
        status: subscriptions.status,
        createdAt: subscriptions.createdAt,
      })
      .from(subscriptions)
      .innerJoin(repositories, eq(subscriptions.repositoryId, repositories.id))
      .where(and(eq(subscriptions.email, email.toLowerCase()), eq(subscriptions.status, "active")));

    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      repository: r.fullName,
      status: r.status,
      createdAt: r.createdAt,
    }));
  }
}
