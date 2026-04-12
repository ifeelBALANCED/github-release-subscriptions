import { describe, expect, it, vi } from "vite-plus/test";
import { RepositoryParseError } from "../domain/index";
import { GitHubIntegrationError, GitHubRateLimitError } from "../infra/github/index";
import { CreateSubscriptionService } from "./create-subscription";
function makeRepos(overrides: Record<string, unknown> = {}) {
  return {
    upsertRepository: vi.fn().mockResolvedValue({
      id: "repo-1",
      owner: "vercel",
      name: "next.js",
      fullName: "vercel/next.js",
      lastSeenTag: null,
      lastCheckedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    findActiveSubscriptionByRepoAndEmail: vi.fn().mockResolvedValue(null),
    createActiveSubscription: vi.fn().mockResolvedValue({
      id: "sub-1",
      repositoryId: "repo-1",
      email: "user@example.com",
      status: "active",
      createdAt: new Date("2025-01-01T00:00:00Z"),
      updatedAt: new Date("2025-01-01T00:00:00Z"),
    }),
    ...overrides,
  };
}
function makeGitHub(overrides: Record<string, unknown> = {}) {
  return {
    ensureRepositoryExists: vi.fn().mockResolvedValue(undefined),
    getLatestRelease: vi.fn(),
    ...overrides,
  };
}
describe("CreateSubscriptionService", () => {
  it("creates subscription successfully", async () => {
    const repos = makeRepos();
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    const result = await svc.execute({ email: "user@example.com", repository: "vercel/next.js" });
    expect(result).toEqual(
      expect.objectContaining({
        id: "sub-1",
        email: "user@example.com",
        repository: "vercel/next.js",
        status: "active",
      }),
    );
    expect(github.ensureRepositoryExists).toHaveBeenCalledWith(
      expect.objectContaining({ owner: "vercel", name: "next.js" }),
    );
    expect(repos.upsertRepository).toHaveBeenCalled();
    expect(repos.createActiveSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ repositoryId: "repo-1", email: "user@example.com" }),
    );
  });
  it("normalizes email to lowercase and trims whitespace", async () => {
    const repos = makeRepos();
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await svc.execute({ email: "  User@Example.COM  ", repository: "vercel/next.js" });
    expect(repos.createActiveSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ email: "user@example.com" }),
    );
  });
  it("throws INVALID_REQUEST for invalid email", async () => {
    const repos = makeRepos();
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(
      svc.execute({ email: "notanemail", repository: "vercel/next.js" }),
    ).rejects.toEqual(expect.objectContaining({ code: "INVALID_REQUEST" }));
    expect(github.ensureRepositoryExists).not.toHaveBeenCalled();
  });
  it("throws INVALID_REQUEST for empty email", async () => {
    const repos = makeRepos();
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(svc.execute({ email: "", repository: "vercel/next.js" })).rejects.toEqual(
      expect.objectContaining({ code: "INVALID_REQUEST" }),
    );
  });
  it("throws RepositoryParseError for invalid repository format", async () => {
    const repos = makeRepos();
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(
      svc.execute({ email: "a@b.com", repository: "not-a-repo" }),
    ).rejects.toBeInstanceOf(RepositoryParseError);
    expect(github.ensureRepositoryExists).not.toHaveBeenCalled();
  });
  it("throws RepositoryParseError for empty repository", async () => {
    const repos = makeRepos();
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(svc.execute({ email: "a@b.com", repository: "" })).rejects.toBeInstanceOf(
      RepositoryParseError,
    );
  });
  it("throws REPOSITORY_NOT_FOUND when GitHub returns 404", async () => {
    const repos = makeRepos();
    const github = makeGitHub({
      ensureRepositoryExists: vi
        .fn()
        .mockRejectedValue(new GitHubIntegrationError("Not Found", 404, undefined)),
    });
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(
      svc.execute({ email: "a@b.com", repository: "owner/nonexistent" }),
    ).rejects.toEqual(expect.objectContaining({ code: "REPOSITORY_NOT_FOUND" }));
    expect(repos.upsertRepository).not.toHaveBeenCalled();
  });
  it("propagates GitHubRateLimitError (429) without wrapping", async () => {
    const repos = makeRepos();
    const github = makeGitHub({
      ensureRepositoryExists: vi
        .fn()
        .mockRejectedValue(new GitHubRateLimitError("Rate limited", 60000, "req-123")),
    });
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(
      svc.execute({ email: "a@b.com", repository: "owner/repo" }),
    ).rejects.toBeInstanceOf(GitHubRateLimitError);
    expect(repos.upsertRepository).not.toHaveBeenCalled();
  });
  it("propagates non-404 GitHubIntegrationError without wrapping", async () => {
    const repos = makeRepos();
    const github = makeGitHub({
      ensureRepositoryExists: vi
        .fn()
        .mockRejectedValue(new GitHubIntegrationError("Server Error", 500, undefined)),
    });
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(
      svc.execute({ email: "a@b.com", repository: "owner/repo" }),
    ).rejects.toBeInstanceOf(GitHubIntegrationError);
  });
  it("returns 409 mapping via DomainError on duplicate active subscription", async () => {
    const repos = makeRepos({
      findActiveSubscriptionByRepoAndEmail: vi.fn().mockResolvedValue({
        id: "sub-1",
        repositoryId: "repo-1",
        email: "a@b.com",
        status: "active",
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    });
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(svc.execute({ email: "a@b.com", repository: "o/r" })).rejects.toEqual(
      expect.objectContaining({ code: "SUBSCRIPTION_CONFLICT" }),
    );
  });
  it("catches PG unique violation (23505) as SUBSCRIPTION_CONFLICT", async () => {
    const pgError = Object.assign(new Error("unique_violation"), { code: "23505" });
    const repos = makeRepos({
      createActiveSubscription: vi.fn().mockRejectedValue(pgError),
    });
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(svc.execute({ email: "a@b.com", repository: "vercel/next.js" })).rejects.toEqual(
      expect.objectContaining({ code: "SUBSCRIPTION_CONFLICT" }),
    );
  });
  it("propagates unknown DB errors", async () => {
    const dbError = new Error("connection lost");
    const repos = makeRepos({
      createActiveSubscription: vi.fn().mockRejectedValue(dbError),
    });
    const github = makeGitHub();
    const svc = new CreateSubscriptionService(repos as never, github as never);
    await expect(svc.execute({ email: "a@b.com", repository: "vercel/next.js" })).rejects.toBe(
      dbError,
    );
  });
});
