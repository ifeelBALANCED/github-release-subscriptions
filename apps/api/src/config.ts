import { type } from "arktype";

const positiveIntFromEnv = type("string.numeric.parse").narrow(
  (n): n is number => Number.isInteger(n) && n > 0,
);

const scanConcurrencyFromEnv = type("string.numeric.parse").narrow(
  (n): n is number => Number.isInteger(n) && n >= 1 && n <= 50,
);

const envSchema = type({
  NODE_ENV: "'development' | 'test' | 'production'",
  PORT: positiveIntFromEnv,
  DATABASE_URL: "string >= 1",
  REDIS_URL: "string",
  GITHUB_TOKEN: "string",
  GITHUB_API_BASE_URL: "string.url",
  SCAN_INTERVAL_MS: positiveIntFromEnv,
  SCAN_CONCURRENCY: scanConcurrencyFromEnv,
  SMTP_HOST: "string >= 1",
  SMTP_PORT: positiveIntFromEnv,
  SMTP_USER: "string",
  SMTP_PASSWORD: "string",
  SMTP_FROM: "string.email",
  LOG_LEVEL: "'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace'",
  GITHUB_CACHE_TTL_SECONDS: positiveIntFromEnv,
});

export type AppEnv = {
  NODE_ENV: "development" | "test" | "production";
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL?: string;
  GITHUB_TOKEN?: string;
  GITHUB_API_BASE_URL: string;
  SCAN_INTERVAL_MS: number;
  SCAN_CONCURRENCY: number;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  SMTP_FROM: string;
  LOG_LEVEL: "fatal" | "error" | "warn" | "info" | "debug" | "trace";
  GITHUB_CACHE_TTL_SECONDS: number;
};

function mergeEnvDefaults(raw: Record<string, string | undefined>): Record<string, string> {
  return {
    NODE_ENV: raw.NODE_ENV ?? "development",
    PORT: raw.PORT ?? "3000",
    DATABASE_URL: raw.DATABASE_URL ?? "",
    REDIS_URL: raw.REDIS_URL ?? "",
    GITHUB_TOKEN: raw.GITHUB_TOKEN ?? "",
    GITHUB_API_BASE_URL: raw.GITHUB_API_BASE_URL ?? "https://api.github.com",
    SCAN_INTERVAL_MS: raw.SCAN_INTERVAL_MS ?? "60000",
    SCAN_CONCURRENCY: raw.SCAN_CONCURRENCY ?? "4",
    SMTP_HOST: raw.SMTP_HOST ?? "localhost",
    SMTP_PORT: raw.SMTP_PORT ?? "1025",
    SMTP_USER: raw.SMTP_USER ?? "",
    SMTP_PASSWORD: raw.SMTP_PASSWORD ?? "",
    SMTP_FROM: raw.SMTP_FROM ?? "releases@example.com",
    LOG_LEVEL: raw.LOG_LEVEL ?? "info",
    GITHUB_CACHE_TTL_SECONDS: raw.GITHUB_CACHE_TTL_SECONDS ?? "600",
  };
}

function emptyToUndefined(s: string): string | undefined {
  return s === "" ? undefined : s;
}

export function loadEnv(processEnv: Record<string, string | undefined>): AppEnv {
  const merged = mergeEnvDefaults(processEnv);
  const parsed = envSchema(merged);
  if (parsed instanceof type.errors) {
    throw new Error(`Invalid environment: ${String(parsed)}`);
  }

  const env: AppEnv = {
    NODE_ENV: parsed.NODE_ENV,
    PORT: parsed.PORT,
    DATABASE_URL: parsed.DATABASE_URL,
    GITHUB_API_BASE_URL: parsed.GITHUB_API_BASE_URL,
    SCAN_INTERVAL_MS: parsed.SCAN_INTERVAL_MS,
    SCAN_CONCURRENCY: parsed.SCAN_CONCURRENCY,
    SMTP_HOST: parsed.SMTP_HOST,
    SMTP_PORT: parsed.SMTP_PORT,
    SMTP_FROM: parsed.SMTP_FROM,
    LOG_LEVEL: parsed.LOG_LEVEL,
    GITHUB_CACHE_TTL_SECONDS: parsed.GITHUB_CACHE_TTL_SECONDS,
  };

  const r = emptyToUndefined(parsed.REDIS_URL);
  if (r !== undefined) env.REDIS_URL = r;

  const token = emptyToUndefined(parsed.GITHUB_TOKEN);
  if (token !== undefined) env.GITHUB_TOKEN = token;

  const smtpUser = emptyToUndefined(parsed.SMTP_USER);
  if (smtpUser !== undefined) env.SMTP_USER = smtpUser;

  const smtpPass = emptyToUndefined(parsed.SMTP_PASSWORD);
  if (smtpPass !== undefined) env.SMTP_PASSWORD = smtpPass;

  return env;
}
