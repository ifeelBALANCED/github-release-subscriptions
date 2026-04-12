import type { GitHubRepositoryRef } from "../../domain/index";
export type { GitHubRepositoryRef };
export type GitHubRelease = {
  id: number;
  tagName: string;
  name: string | null;
  htmlUrl: string;
  url: string;
  publishedAt: string | null;
};
export type GitHubClient = {
  ensureRepositoryExists(ref: GitHubRepositoryRef): Promise<void>;
  getLatestRelease(
    ref: GitHubRepositoryRef,
    options: {
      bypassCache: boolean;
    },
  ): Promise<GitHubRelease | null>;
};
