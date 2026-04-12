import {
  DomainError,
  emailString,
  parseGitHubRepository,
  RepositoryParseError,
} from "../domain/index";
import { GitHubIntegrationError } from "../infra/github/index";
import type { SubscriptionRepository } from "../infra/db/index";
import type { GitHubClient } from "../infra/github/index";
import { type } from "arktype";

export type CreateSubscriptionInput = {
  email: string;
  repository: string;
};

export type CreateSubscriptionResult = {
  id: string;
  email: string;
  repository: string;
  status: "active" | "cancelled";
  createdAt: Date;
};

export class CreateSubscriptionService {
  constructor(
    private readonly repos: SubscriptionRepository,
    private readonly github: GitHubClient,
  ) {}

  async execute(input: CreateSubscriptionInput): Promise<CreateSubscriptionResult> {
    const email = input.email.trim().toLowerCase();
    const emailResult = emailString(email);
    if (emailResult instanceof type.errors) {
      throw new DomainError("INVALID_REQUEST", "Invalid email");
    }

    let ref;
    try {
      ref = parseGitHubRepository(input.repository);
    } catch (err) {
      if (err instanceof RepositoryParseError) throw err;
      throw new DomainError("INVALID_REPOSITORY_FORMAT", "Invalid repository");
    }

    try {
      await this.github.ensureRepositoryExists(ref);
    } catch (err) {
      if (err instanceof GitHubIntegrationError && err.status === 404) {
        throw new DomainError("REPOSITORY_NOT_FOUND", "GitHub repository was not found");
      }
      throw err;
    }

    const repoRow = await this.repos.upsertRepository(ref);

    const existing = await this.repos.findActiveSubscriptionByRepoAndEmail(repoRow.id, email);
    if (existing) {
      throw new DomainError("SUBSCRIPTION_CONFLICT", "Subscription already exists");
    }

    try {
      const sub = await this.repos.createActiveSubscription({
        repositoryId: repoRow.id,
        email,
      });
      return {
        id: sub.id,
        email: sub.email,
        repository: ref.fullName,
        status: sub.status,
        createdAt: sub.createdAt,
      };
    } catch (err) {
      const code = extractPgErrorCode(err);
      if (code === "23505") {
        throw new DomainError("SUBSCRIPTION_CONFLICT", "Subscription already exists");
      }
      throw err;
    }
  }
}

function extractPgErrorCode(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}
