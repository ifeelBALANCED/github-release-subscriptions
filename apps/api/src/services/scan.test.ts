import { describe, expect, it, vi } from "vite-plus/test";
import { ScanService } from "./scan";
const makeRepo = (overrides: Partial<ReturnType<typeof defaultRepo>> = {}) =>
  ({ ...defaultRepo(), ...overrides }) as ReturnType<typeof defaultRepo>;
function defaultRepo() {
  return {
    id: "repo-1",
    owner: "vercel",
    name: "next.js",
    fullName: "vercel/next.js",
    lastSeenTag: null as string | null,
    lastCheckedAt: null as Date | null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
function makeSubscription(id = "sub-1", email = "user@example.com") {
  return {
    id,
    repositoryId: "repo-1",
    email,
    status: "active" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
function makeDeps(overrides: Record<string, unknown> = {}) {
  return {
    repos: {
      listRepositoriesWithActiveSubscriptions: vi.fn().mockResolvedValue([makeRepo()]),
      listActiveSubscriptionsForRepository: vi.fn().mockResolvedValue([makeSubscription()]),
      updateRepositoryScanMetadata: vi.fn().mockResolvedValue(undefined),
      tryCreateDelivery: vi.fn().mockResolvedValue({ created: true, deliveryId: "del-1" }),
      markDeliverySent: vi.fn().mockResolvedValue(undefined),
      markDeliveryFailed: vi.fn().mockResolvedValue(undefined),
    },
    github: {
      getLatestRelease: vi
        .fn()
        .mockResolvedValue({ tagName: "v1.0.0", url: null, htmlUrl: null, name: null }),
    },
    email: {
      send: vi.fn().mockResolvedValue(undefined),
    },
    logger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    },
    concurrency: 4,
    ...overrides,
  };
}
describe("ScanService", () => {
  it("baseline: records tag but does NOT send email on first scan", async () => {
    const deps = makeDeps();
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-1",
      expect.objectContaining({ lastSeenTag: "v1.0.0" }),
    );
    expect(deps.email.send).not.toHaveBeenCalled();
    expect(deps.repos.tryCreateDelivery).not.toHaveBeenCalled();
  });
  it("noop: no email when tag is unchanged", async () => {
    const deps = makeDeps();
    (
      deps.repos.listRepositoriesWithActiveSubscriptions as ReturnType<typeof vi.fn>
    ).mockResolvedValue([makeRepo({ lastSeenTag: "v1.0.0" })]);
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>).mockResolvedValue({
      tagName: "v1.0.0",
      url: null,
      htmlUrl: null,
      name: null,
    });
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.email.send).not.toHaveBeenCalled();
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-1",
      expect.not.objectContaining({ lastSeenTag: expect.anything() }),
    );
  });
  it("notify: sends email and updates last_seen_tag when new release detected", async () => {
    const deps = makeDeps();
    (
      deps.repos.listRepositoriesWithActiveSubscriptions as ReturnType<typeof vi.fn>
    ).mockResolvedValue([makeRepo({ lastSeenTag: "v1.0.0" })]);
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>).mockResolvedValue({
      tagName: "v1.1.0",
      url: "https://api.github.com/repos/vercel/next.js/releases/1",
      htmlUrl: "https://github.com/vercel/next.js/releases/tag/v1.1.0",
      name: "v1.1.0",
    });
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.repos.tryCreateDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ releaseTag: "v1.1.0" }),
    );
    expect(deps.email.send).toHaveBeenCalledTimes(1);
    expect(deps.repos.markDeliverySent).toHaveBeenCalledWith("del-1");
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-1",
      expect.objectContaining({ lastSeenTag: "v1.1.0" }),
    );
  });
  it("dedup: skips sending when delivery already exists", async () => {
    const deps = makeDeps();
    (
      deps.repos.listRepositoriesWithActiveSubscriptions as ReturnType<typeof vi.fn>
    ).mockResolvedValue([makeRepo({ lastSeenTag: "v1.0.0" })]);
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>).mockResolvedValue({
      tagName: "v1.1.0",
      url: null,
      htmlUrl: null,
      name: null,
    });
    (deps.repos.tryCreateDelivery as ReturnType<typeof vi.fn>).mockResolvedValue({
      created: false,
      deliveryId: null,
    });
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.email.send).not.toHaveBeenCalled();
  });
  it("email failure: marks delivery failed, continues", async () => {
    const deps = makeDeps();
    (
      deps.repos.listRepositoriesWithActiveSubscriptions as ReturnType<typeof vi.fn>
    ).mockResolvedValue([makeRepo({ lastSeenTag: "v1.0.0" })]);
    (deps.repos.listActiveSubscriptionsForRepository as ReturnType<typeof vi.fn>).mockResolvedValue(
      [makeSubscription("sub-1", "a@b.com"), makeSubscription("sub-2", "c@d.com")],
    );
    (deps.repos.tryCreateDelivery as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({ created: true, deliveryId: "del-1" })
      .mockResolvedValueOnce({ created: true, deliveryId: "del-2" });
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>).mockResolvedValue({
      tagName: "v1.1.0",
      url: null,
      htmlUrl: null,
      name: null,
    });
    (deps.email.send as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error("SMTP failure"))
      .mockResolvedValueOnce(undefined);
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.repos.markDeliveryFailed).toHaveBeenCalledWith("del-1", "SMTP failure");
    expect(deps.repos.markDeliverySent).toHaveBeenCalledWith("del-2");
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-1",
      expect.not.objectContaining({ lastSeenTag: expect.anything() }),
    );
  });
  it("all-success: advances last_seen_tag when every delivery succeeds", async () => {
    const deps = makeDeps();
    (
      deps.repos.listRepositoriesWithActiveSubscriptions as ReturnType<typeof vi.fn>
    ).mockResolvedValue([makeRepo({ lastSeenTag: "v1.0.0" })]);
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>).mockResolvedValue({
      tagName: "v1.1.0",
      url: null,
      htmlUrl: null,
      name: null,
    });
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-1",
      expect.objectContaining({ lastSeenTag: "v1.1.0" }),
    );
  });
  it("per-repo failure: error in one repo does not prevent scanning others", async () => {
    const deps = makeDeps();
    const repo1 = makeRepo({ id: "repo-1", fullName: "bad/repo", lastSeenTag: "v1.0.0" });
    const repo2 = makeRepo({
      id: "repo-2",
      fullName: "good/repo",
      owner: "good",
      name: "repo",
      lastSeenTag: "v1.0.0",
    });
    (
      deps.repos.listRepositoriesWithActiveSubscriptions as ReturnType<typeof vi.fn>
    ).mockResolvedValue([repo1, repo2]);
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error("GitHub 500"))
      .mockResolvedValueOnce({ tagName: "v1.0.0", url: null, htmlUrl: null, name: null });
    const svc = new ScanService(deps as never);
    await expect(svc.scanAllRepositories()).resolves.toBeUndefined();
    expect(deps.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ repository: "bad/repo" }),
      expect.any(String),
    );
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-2",
      expect.anything(),
    );
  });
  it("no releases: updates last_checked_at but not last_seen_tag", async () => {
    const deps = makeDeps();
    (deps.github.getLatestRelease as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const svc = new ScanService(deps as never);
    await svc.scanAllRepositories();
    expect(deps.repos.updateRepositoryScanMetadata).toHaveBeenCalledWith(
      "repo-1",
      expect.not.objectContaining({ lastSeenTag: expect.anything() }),
    );
    expect(deps.email.send).not.toHaveBeenCalled();
  });
});
