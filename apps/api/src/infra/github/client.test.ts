import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createLogger } from "../logger";
import { createGitHubClient } from "./client";
import { GitHubRateLimitError } from "./errors";
const logger = createLogger("error");
describe("createGitHubClient retries", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });
  it("retries on 429 then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "rate limit" }), {
          status: 429,
          headers: { "retry-after": "0" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 1,
            tag_name: "v1",
            name: "v1",
            html_url: "https://example.com",
            url: "https://api.github.com/repos/o/r/releases/1",
            published_at: "2020-01-01T00:00:00Z",
          }),
          { status: 200 },
        ),
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const github = createGitHubClient({
      baseUrl: "https://api.github.com",
      userAgent: "test",
      maxAttempts: 5,
      logger,
      cacheTtlSeconds: 600,
    });
    const release = await github.getLatestRelease(
      { owner: "o", name: "r", fullName: "o/r" },
      { bypassCache: true },
    );
    expect(release?.tagName).toBe("v1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("treats 403 + x-ratelimit-remaining:0 as rate limited and retries", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "rate limit" }), {
          status: 403,
          headers: { "x-ratelimit-remaining": "0", "retry-after": "0" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 1,
            tag_name: "v2",
            name: "v2",
            html_url: "https://example.com",
            url: "https://api.github.com/repos/o/r/releases/1",
            published_at: null,
          }),
          { status: 200 },
        ),
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const github = createGitHubClient({
      baseUrl: "https://api.github.com",
      userAgent: "test",
      maxAttempts: 5,
      logger,
      cacheTtlSeconds: 600,
    });
    const release = await github.getLatestRelease(
      { owner: "o", name: "r", fullName: "o/r" },
      { bypassCache: true },
    );
    expect(release?.tagName).toBe("v2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("throws GitHubRateLimitError after max attempts", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "rate limit" }), {
        status: 429,
        headers: { "retry-after": "0" },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const github = createGitHubClient({
      baseUrl: "https://api.github.com",
      userAgent: "test",
      maxAttempts: 2,
      logger,
      cacheTtlSeconds: 600,
    });
    await expect(
      github.getLatestRelease({ owner: "o", name: "r", fullName: "o/r" }, { bypassCache: true }),
    ).rejects.toBeInstanceOf(GitHubRateLimitError);
  });
});
