import {
  CreateSubscriptionService,
  DeleteSubscriptionService,
  ListSubscriptionsService,
  ScanService,
} from "./services/index";
import { createDatabase, type PGlite, SubscriptionRepository } from "./infra/db/index";
import { createSmtpEmailSender } from "./infra/email/index";
import { createGitHubClient } from "./infra/github/index";
import { createLogger } from "./infra/logger";
import type { AppEnv } from "./config";
import Redis from "ioredis";

export type AppContext = {
  env: AppEnv;
  subscriptionRepo: SubscriptionRepository;
  createSubscription: CreateSubscriptionService;
  listSubscriptions: ListSubscriptionsService;
  deleteSubscription: DeleteSubscriptionService;
  scan: ScanService;
  logger: ReturnType<typeof createLogger>;
  redis: Redis | null;
  pglite: PGlite;
  shutdown: () => Promise<void>;
};

export async function createAppContext(env: AppEnv): Promise<AppContext> {
  const logger = createLogger(env.LOG_LEVEL);
  const { db, pglite } = await createDatabase(env.DATABASE_URL);
  const subscriptionRepo = new SubscriptionRepository(db);

  const redis = env.REDIS_URL ? new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2 }) : null;

  const github = createGitHubClient({
    baseUrl: env.GITHUB_API_BASE_URL,
    userAgent: "release-notifier/1.0",
    maxAttempts: 6,
    logger,
    cacheTtlSeconds: env.GITHUB_CACHE_TTL_SECONDS,
    ...(env.GITHUB_TOKEN ? { token: env.GITHUB_TOKEN } : {}),
    ...(redis ? { redis } : {}),
  });

  const email = createSmtpEmailSender({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    from: env.SMTP_FROM,
    ...(env.SMTP_USER ? { user: env.SMTP_USER } : {}),
    ...(env.SMTP_PASSWORD ? { password: env.SMTP_PASSWORD } : {}),
  });

  const createSubscription = new CreateSubscriptionService(subscriptionRepo, github);
  const listSubscriptions = new ListSubscriptionsService(subscriptionRepo);
  const deleteSubscription = new DeleteSubscriptionService(subscriptionRepo);

  const scan = new ScanService({
    repos: subscriptionRepo,
    github,
    email,
    logger,
    concurrency: env.SCAN_CONCURRENCY,
  });

  return {
    env,
    subscriptionRepo,
    createSubscription,
    listSubscriptions,
    deleteSubscription,
    scan,
    logger,
    redis,
    pglite,
    shutdown: async () => {
      await pglite.close();
      if (redis) {
        redis.disconnect();
      }
    },
  };
}
