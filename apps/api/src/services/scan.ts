import { decideReleaseScan } from "../domain/index";
import type { RepositoryRow, SubscriptionRepository } from "../infra/db/index";
import type { EmailSender } from "../infra/email/index";
import type { GitHubClient } from "../infra/github/index";
import type { AppLogger } from "../infra/logger";

export type ScanServiceDeps = {
  repos: SubscriptionRepository;
  github: GitHubClient;
  email: EmailSender;
  logger: AppLogger;
  concurrency: number;
};

export class ScanService {
  constructor(private readonly deps: ScanServiceDeps) {}

  async scanAllRepositories(): Promise<void> {
    const repos = await this.deps.repos.listRepositoriesWithActiveSubscriptions();
    this.deps.logger.info({ count: repos.length }, "Scanning repositories");

    await runWithConcurrency(repos, this.deps.concurrency, async (repo) => {
      try {
        await this.scanOneRepository(repo);
      } catch (err) {
        this.deps.logger.error({ err, repository: repo.fullName }, "Failed to scan repository");
      }
    });
  }

  private async scanOneRepository(repoRow: RepositoryRow): Promise<void> {
    const fullName = repoRow.fullName;
    const owner = repoRow.owner;
    const name = repoRow.name;
    const repositoryId = repoRow.id;

    const latest = await this.deps.github.getLatestRelease(
      { owner, name, fullName },
      { bypassCache: true },
    );
    const latestTag = latest?.tagName ?? null;

    const decision = decideReleaseScan({
      lastSeenTag: repoRow.lastSeenTag,
      latestTag,
    });
    const now = new Date();

    if (decision.action === "noop") {
      await this.deps.repos.updateRepositoryScanMetadata(repositoryId, { lastCheckedAt: now });
      return;
    }

    if (decision.action === "baseline") {
      await this.deps.repos.updateRepositoryScanMetadata(repositoryId, {
        lastCheckedAt: now,
        lastSeenTag: decision.tag,
      });
      this.deps.logger.info({ repository: fullName, tag: decision.tag }, "Baselined repository");
      return;
    }

    const subscribers = await this.deps.repos.listActiveSubscriptionsForRepository(repositoryId);
    let anyFailed = false;

    for (const sub of subscribers) {
      const created = await this.deps.repos.tryCreateDelivery({
        subscriptionId: sub.id,
        releaseTag: decision.toTag,
        releaseUrl: latest?.url ?? null,
        releaseHtmlUrl: latest?.htmlUrl ?? null,
        releaseName: latest?.name ?? null,
      });

      if (!created.created || !created.deliveryId) {
        continue;
      }

      const subject = `New release: ${fullName} ${decision.toTag}`;
      const text = [
        `Repository: ${fullName}`,
        `Release: ${decision.toTag}`,
        latest?.name ? `Name: ${latest.name}` : null,
        latest?.htmlUrl ? `URL: ${latest.htmlUrl}` : null,
        `Date: ${new Date().toISOString()}`,
        "",
        `You are receiving this because you subscribed to release notifications.`,
      ]
        .filter(Boolean)
        .join("\n");

      try {
        await this.deps.email.send({
          to: sub.email,
          subject,
          text,
        });
        await this.deps.repos.markDeliverySent(created.deliveryId);
      } catch (err) {
        anyFailed = true;
        const message = err instanceof Error ? err.message : "unknown error";
        await this.deps.repos.markDeliveryFailed(created.deliveryId, message);
        this.deps.logger.error({ err, subscriptionId: sub.id }, "Failed to send release email");
      }
    }

    await this.deps.repos.updateRepositoryScanMetadata(repositoryId, {
      lastCheckedAt: now,
      ...(anyFailed ? {} : { lastSeenTag: decision.toTag }),
    });
  }
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }

  const queue = [...items];
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) {
        return;
      }
      await fn(next);
    }
  });

  await Promise.all(workers);
}
