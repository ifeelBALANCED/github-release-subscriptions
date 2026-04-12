import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { Elysia, t } from "elysia";
import type { AppContext } from "./composition";
import { mapErrorToHttp } from "./http/error-mapper";

export type ScanJob = {
  stop: () => void;
};

function startScanJob(context: AppContext): ScanJob {
  const intervalMs = Math.max(1000, context.env.SCAN_INTERVAL_MS);
  const run = () => {
    void context.scan.scanAllRepositories().catch((err) => {
      context.logger.error({ err }, "Scheduled scan failed");
    });
  };
  const handle = setInterval(run, intervalMs);
  context.logger.info({ intervalMs }, "Release scanner started");
  return { stop: () => clearInterval(handle) };
}

export type BuildAppOptions = {
  startScanner?: boolean;
};

export function buildApp(context: AppContext, options: BuildAppOptions = {}) {
  const startScanner = options.startScanner ?? true;
  const scanJob: ScanJob = startScanner ? startScanJob(context) : { stop: () => {} };

  const app = new Elysia({ name: "release-notifier" })
    .use(
      cors({
        origin: context.env.NODE_ENV === "development",
      }),
    )
    .onError(({ code, error, set }) => {
      if (code === "VALIDATION") {
        set.status = 400;
        return { error: "INVALID_REQUEST", message: error.message };
      }
    })
    .get("/health", () => ({ status: "ok" as const }), {
      detail: {
        tags: ["System"],
        summary: "Liveness probe",
      },
    })
    .get(
      "/ready",
      async () => {
        try {
          await context.pglite.sql`SELECT 1`;
          return { status: "ready" as const };
        } catch {
          return new Response(
            JSON.stringify({ error: "NOT_READY", message: "Database unavailable" }),
            {
              status: 503,
              headers: { "content-type": "application/json" },
            },
          );
        }
      },
      {
        detail: {
          tags: ["System"],
          summary: "Readiness probe",
        },
      },
    )
    .post(
      "/v1/subscriptions",
      async ({ body }) => {
        try {
          const result = await context.createSubscription.execute({
            email: body.email,
            repository: body.repository,
          });
          return new Response(
            JSON.stringify({
              id: result.id,
              email: result.email,
              repository: result.repository,
              status: result.status,
              createdAt: result.createdAt.toISOString(),
            }),
            {
              status: 201,
              headers: { "content-type": "application/json" },
            },
          );
        } catch (err) {
          const mapped = mapErrorToHttp(err);
          return new Response(JSON.stringify(mapped.body), {
            status: mapped.status,
            headers: { "content-type": "application/json" },
          });
        }
      },
      {
        body: t.Object({
          email: t.String({ minLength: 1 }),
          repository: t.String({ minLength: 1 }),
        }),
        detail: {
          tags: ["Subscriptions"],
          summary: "Create subscription",
        },
      },
    )
    .get(
      "/v1/subscriptions",
      async ({ query }) => {
        try {
          const results = await context.listSubscriptions.execute({ email: query.email });
          return new Response(
            JSON.stringify({
              subscriptions: results.map((s) => ({
                id: s.id,
                email: s.email,
                repository: s.repository,
                status: s.status,
                createdAt: s.createdAt.toISOString(),
              })),
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        } catch (err) {
          const mapped = mapErrorToHttp(err);
          return new Response(JSON.stringify(mapped.body), {
            status: mapped.status,
            headers: { "content-type": "application/json" },
          });
        }
      },
      {
        query: t.Object({
          email: t.String({ minLength: 1 }),
        }),
        detail: {
          tags: ["Subscriptions"],
          summary: "List subscriptions by email",
        },
      },
    )
    .delete(
      "/v1/subscriptions/:subscriptionId",
      async ({ params }) => {
        try {
          await context.deleteSubscription.execute(params.subscriptionId);
          return new Response(null, { status: 204 });
        } catch (err) {
          const mapped = mapErrorToHttp(err);
          return new Response(JSON.stringify(mapped.body), {
            status: mapped.status,
            headers: { "content-type": "application/json" },
          });
        }
      },
      {
        params: t.Object({
          subscriptionId: t.String({ format: "uuid" }),
        }),
        detail: {
          tags: ["Subscriptions"],
          summary: "Cancel subscription",
        },
      },
    )
    .use(
      openapi({
        path: "/openapi",
        documentation: {
          info: {
            title: "GitHub Release Notifier API",
            version: "1.0.0",
            description:
              "Contract-aligned API. Canonical OpenAPI YAML lives in /contracts/openapi.yaml in the repository.",
          },
          tags: [
            { name: "Subscriptions", description: "Subscription management" },
            { name: "System", description: "Health and observability" },
          ],
        },
      }),
    );

  return { app, scanJob };
}
