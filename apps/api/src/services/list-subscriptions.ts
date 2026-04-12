import { assertEmailForListSubscriptions } from "../domain/index";
import type { SubscriptionRepository, SubscriptionWithRepository } from "../infra/db/index";

export type ListSubscriptionsInput = {
  email: string;
};

export type ListSubscriptionsResult = SubscriptionWithRepository[];

export class ListSubscriptionsService {
  constructor(private readonly repos: SubscriptionRepository) {}

  async execute(input: ListSubscriptionsInput): Promise<ListSubscriptionsResult> {
    const email = assertEmailForListSubscriptions(input.email);
    return this.repos.listActiveSubscriptionsByEmail(email);
  }
}
