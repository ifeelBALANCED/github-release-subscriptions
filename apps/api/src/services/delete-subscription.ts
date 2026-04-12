import { DomainError } from "../domain/index";
import type { SubscriptionRepository } from "../infra/db/index";

export class DeleteSubscriptionService {
  constructor(private readonly repos: SubscriptionRepository) {}

  async execute(subscriptionId: string): Promise<void> {
    const existing = await this.repos.getSubscriptionById(subscriptionId);
    if (!existing) {
      throw new DomainError("SUBSCRIPTION_NOT_FOUND", "Subscription not found");
    }

    await this.repos.cancelSubscription(subscriptionId);
  }
}
