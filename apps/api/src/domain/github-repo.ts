import { type } from "arktype";
import { DomainError } from "./errors";
import { githubOwnerSegment, githubRepoSegment } from "./validation";

export type GitHubRepositoryRef = {
  owner: string;
  name: string;
  fullName: string;
};

export class RepositoryParseError extends DomainError {
  constructor(message: string) {
    super("INVALID_REPOSITORY_FORMAT", message);
    this.name = "RepositoryParseError";
  }
}

export function parseGitHubRepository(raw: string): GitHubRepositoryRef {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new RepositoryParseError("Repository must not be empty");
  }

  const parts = trimmed.split("/").filter(Boolean);
  if (parts.length !== 2) {
    throw new RepositoryParseError('Repository must be in "owner/name" form');
  }

  const [owner, name] = parts;
  if (!owner || !name) {
    throw new RepositoryParseError('Repository must be in "owner/name" form');
  }

  const o = githubOwnerSegment(owner);
  const n = githubRepoSegment(name);
  if (o instanceof type.errors || n instanceof type.errors) {
    throw new RepositoryParseError("Repository contains invalid characters");
  }

  return {
    owner: o,
    name: n,
    fullName: `${o}/${n}`,
  };
}
