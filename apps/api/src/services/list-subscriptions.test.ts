import { describe, expect, it, vi } from "vite-plus/test";
import { DomainError } from "../domain/index";
import { ListSubscriptionsService } from "./list-subscriptions";
const makeSubscriptionWithRepo = (email: string, repo: string) => ({
  id: "sub-1",
  email,
  repository: repo,
  status: "active" as const,
  createdAt: new Date(),
});
describe("ListSubscriptionsService", () => {
  it("returns active subscriptions for a valid email", async () => {
    const items = [
      makeSubscriptionWithRepo("user@example.com", "vercel/next.js"),
      makeSubscriptionWithRepo("user@example.com", "facebook/react"),
    ];
    const repos = {
      listActiveSubscriptionsByEmail: vi.fn().mockResolvedValue(items),
    };
    const svc = new ListSubscriptionsService(repos as never);
    const result = await svc.execute({ email: "user@example.com" });
    expect(result).toHaveLength(2);
    expect(result[0]?.repository).toBe("vercel/next.js");
    expect(repos.listActiveSubscriptionsByEmail).toHaveBeenCalledWith("user@example.com");
  });
  it("normalizes email to lowercase before querying", async () => {
    const repos = {
      listActiveSubscriptionsByEmail: vi.fn().mockResolvedValue([]),
    };
    const svc = new ListSubscriptionsService(repos as never);
    await svc.execute({ email: "User@Example.COM" });
    expect(repos.listActiveSubscriptionsByEmail).toHaveBeenCalledWith("user@example.com");
  });
  it("throws INVALID_REQUEST for missing email", async () => {
    const repos = { listActiveSubscriptionsByEmail: vi.fn() };
    const svc = new ListSubscriptionsService(repos as never);
    await expect(svc.execute({ email: "" })).rejects.toMatchObject({
      code: "INVALID_REQUEST",
    });
    expect(repos.listActiveSubscriptionsByEmail).not.toHaveBeenCalled();
  });
  it("throws INVALID_REQUEST for malformed email", async () => {
    const repos = { listActiveSubscriptionsByEmail: vi.fn() };
    const svc = new ListSubscriptionsService(repos as never);
    await expect(svc.execute({ email: "not-an-email" })).rejects.toBeInstanceOf(DomainError);
  });
  it("returns empty array when subscriber has no active subscriptions", async () => {
    const repos = {
      listActiveSubscriptionsByEmail: vi.fn().mockResolvedValue([]),
    };
    const svc = new ListSubscriptionsService(repos as never);
    const result = await svc.execute({ email: "nobody@example.com" });
    expect(result).toEqual([]);
  });
});
