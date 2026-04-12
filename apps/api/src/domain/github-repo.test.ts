import { describe, expect, it } from "vite-plus/test";
import { parseGitHubRepository, RepositoryParseError } from "./github-repo";
describe("parseGitHubRepository", () => {
  it("parses valid owner/repo", () => {
    const r = parseGitHubRepository("octocat/Hello-World");
    expect(r.owner).toBe("octocat");
    expect(r.name).toBe("Hello-World");
    expect(r.fullName).toBe("octocat/Hello-World");
  });
  it("rejects missing slash", () => {
    expect(() => parseGitHubRepository("octocat")).toThrow(RepositoryParseError);
  });
  it("rejects extra segments", () => {
    expect(() => parseGitHubRepository("a/b/c")).toThrow(RepositoryParseError);
  });
});
