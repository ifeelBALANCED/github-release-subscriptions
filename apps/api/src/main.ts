import { loadEnv } from "./config";
import { buildApp } from "./app";
import { createAppContext } from "./composition";

const env = loadEnv(process.env);
const ctx = await createAppContext(env);
const { app, scanJob } = buildApp(ctx);

app.listen({ port: env.PORT, hostname: "0.0.0.0" });
ctx.logger.info({ port: env.PORT }, "REST API listening");

void ctx.scan.scanAllRepositories().catch((err) => {
  ctx.logger.error({ err }, "Initial scan failed");
});

const shutdown = async () => {
  scanJob.stop();
  await ctx.shutdown();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
