import type { GitHubRepositoryRef } from "../../domain/index";
import type { AppLogger } from "../logger";
import Redis from "ioredis";
import { GitHubIntegrationError, GitHubRateLimitError } from "./errors";
import type { GitHubClient, GitHubRelease } from "./types";

export type GitHubHttpClientConfig = {
  baseUrl: string;
  token?: string;
  userAgent: string;
  maxAttempts: number;
  logger: AppLogger;
  redis?: Redis;
  cacheTtlSeconds: number;
};

type ReleaseApi = {
  id: number;
  tag_name: string;
  name: string | null;
  html_url: string;
  url: string;
  published_at: string | null;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterSeconds(header: string | null): number | null {
  if (!header) return null;

  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10) * 1000;
  }

  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function isPrimaryRateLimited(response: Response): boolean {
  return response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0";
}

function computeRateLimitBackoff(response: Response, attempt: number): number {
  const retryAfter = parseRetryAfterSeconds(response.headers.get("retry-after"));
  if (retryAfter !== null) return retryAfter;

  const resetHeader = response.headers.get("x-ratelimit-reset");
  if (resetHeader) {
    const resetMs = Number.parseInt(resetHeader, 10) * 1000;
    if (Number.isFinite(resetMs)) {
      return Math.max(0, resetMs - Date.now());
    }
  }

  return jitterMs(1000 * Math.min(60, 2 ** attempt));
}

function jitterMs(base: number): number {
  return Math.floor(base * (0.5 + Math.random()));
}

export function createGitHubClient(config: GitHubHttpClientConfig): GitHubClient {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": config.userAgent,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (config.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }

  async function requestJson<T>(
    path: string,
    init?: RequestInit & {
      bypassCache?: boolean;
    },
  ): Promise<{
    status: number;
    json: T | null;
  }> {
    const url = `${config.baseUrl.replace(/\/$/, "")}${path}`;
    const bypassCache = init?.bypassCache === true;

    if (config.redis && !bypassCache) {
      const key = `gh:${path}`;
      const cached = await config.redis.get(key);
      if (cached) {
        return { status: 200, json: JSON.parse(cached) as T };
      }
    }

    let attempt = 0;
    for (;;) {
      attempt += 1;
      const response = await fetch(url, {
        ...init,
        headers: {
          ...headers,
          ...(init?.headers as Record<string, string> | undefined),
        },
      });
      const rid = response.headers.get("x-github-request-id") ?? undefined;

      if (response.status === 429 || isPrimaryRateLimited(response)) {
        const retryAfter = computeRateLimitBackoff(response, attempt);
        if (attempt >= config.maxAttempts) {
          throw new GitHubRateLimitError("GitHub rate limited", retryAfter, rid);
        }
        config.logger.warn(
          { attempt, retryAfter, status: response.status },
          "GitHub rate limited, backing off",
        );
        await sleep(retryAfter);
        continue;
      }

      if (response.status >= 500 && response.status <= 599) {
        if (attempt >= config.maxAttempts) {
          throw new GitHubIntegrationError(
            `GitHub server error: ${response.status}`,
            response.status,
            rid,
          );
        }
        await sleep(jitterMs(250 * 2 ** attempt));
        continue;
      }

      if (response.status === 404) {
        return { status: 404, json: null };
      }

      if (!response.ok) {
        throw new GitHubIntegrationError(
          `GitHub request failed: ${response.status}`,
          response.status,
          rid,
        );
      }

      const json = (await response.json()) as T;
      if (config.redis && response.ok && !bypassCache) {
        const key = `gh:${path}`;
        await config.redis.set(key, JSON.stringify(json), "EX", config.cacheTtlSeconds);
      }

      return { status: response.status, json };
    }
  }

  return {
    async ensureRepositoryExists(ref: GitHubRepositoryRef): Promise<void> {
      const path = `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}`;
      const res = await requestJson<unknown>(path, { method: "GET" });
      if (res.status === 404) {
        throw new GitHubIntegrationError("Repository not found", 404, undefined);
      }
    },

    async getLatestRelease(
      ref: GitHubRepositoryRef,
      options: {
        bypassCache: boolean;
      },
    ): Promise<GitHubRelease | null> {
      const path = `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}/releases/latest`;
      const res = await requestJson<ReleaseApi>(path, {
        method: "GET",
        bypassCache: options.bypassCache,
      });

      if (res.status === 404) return null;
      if (!res.json) return null;

      const r = res.json;
      return {
        id: r.id,
        tagName: r.tag_name,
        name: r.name,
        htmlUrl: r.html_url,
        url: r.url,
        publishedAt: r.published_at,
      };
    },
  };
}
