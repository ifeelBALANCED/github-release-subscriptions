import { describe, expect, it, vi } from "vite-plus/test";
import { DomainError } from "../domain/index";
import { DeleteSubscriptionService } from "./delete-subscription";
const makeSubscriptionRow = (id: string) => ({
  id,
  repositoryId: "repo-1",
  email: "a@b.com",
  status: "active" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
});
describe("DeleteSubscriptionService", () => {
  it("cancels an existing active subscription", async () => {
    const row = makeSubscriptionRow("sub-1");
    const repos = {
      getSubscriptionById: vi.fn().mockResolvedValue(row),
      cancelSubscription: vi.fn().mockResolvedValue(true),
    };
    const svc = new DeleteSubscriptionService(repos as never);
    await expect(svc.execute("sub-1")).resolves.toBeUndefined();
    expect(repos.cancelSubscription).toHaveBeenCalledWith("sub-1");
  });
  it("throws SUBSCRIPTION_NOT_FOUND when subscription does not exist", async () => {
    const repos = {
      getSubscriptionById: vi.fn().mockResolvedValue(null),
      cancelSubscription: vi.fn(),
    };
    const svc = new DeleteSubscriptionService(repos as never);
    await expect(svc.execute("missing-id")).rejects.toMatchObject({
      code: "SUBSCRIPTION_NOT_FOUND",
    });
    expect(repos.cancelSubscription).not.toHaveBeenCalled();
  });
  it("throws DomainError instance on not found", async () => {
    const repos = {
      getSubscriptionById: vi.fn().mockResolvedValue(null),
      cancelSubscription: vi.fn(),
    };
    const svc = new DeleteSubscriptionService(repos as never);
    await expect(svc.execute("x")).rejects.toBeInstanceOf(DomainError);
  });
});
