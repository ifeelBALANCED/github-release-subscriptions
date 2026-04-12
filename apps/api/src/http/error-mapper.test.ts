import { describe, expect, it } from "vite-plus/test";
import { DomainError } from "../domain/index";
import { GitHubIntegrationError, GitHubRateLimitError } from "../infra/github/index";
import { mapErrorToHttp } from "./error-mapper";
describe("mapErrorToHttp", () => {
  it("INVALID_REPOSITORY_FORMAT -> 400", () => {
    const err = new DomainError("INVALID_REPOSITORY_FORMAT", "bad format");
    expect(mapErrorToHttp(err).status).toBe(400);
  });
  it("INVALID_REQUEST -> 400", () => {
    const err = new DomainError("INVALID_REQUEST", "bad input");
    expect(mapErrorToHttp(err).status).toBe(400);
  });
  it("REPOSITORY_NOT_FOUND -> 404", () => {
    const err = new DomainError("REPOSITORY_NOT_FOUND", "not found");
    expect(mapErrorToHttp(err).status).toBe(404);
  });
  it("SUBSCRIPTION_CONFLICT -> 409", () => {
    const err = new DomainError("SUBSCRIPTION_CONFLICT", "conflict");
    expect(mapErrorToHttp(err).status).toBe(409);
  });
  it("SUBSCRIPTION_NOT_FOUND -> 404", () => {
    const err = new DomainError("SUBSCRIPTION_NOT_FOUND", "not found");
    expect(mapErrorToHttp(err).status).toBe(404);
  });
  it("GitHubIntegrationError with 404 -> 404 with REPOSITORY_NOT_FOUND", () => {
    const err = new GitHubIntegrationError("not found", 404, undefined);
    const result = mapErrorToHttp(err);
    expect(result.status).toBe(404);
    expect(result.body.error).toBe("REPOSITORY_NOT_FOUND");
  });
  it("GitHubIntegrationError with 5xx -> 502", () => {
    const err = new GitHubIntegrationError("server error", 500, undefined);
    expect(mapErrorToHttp(err).status).toBe(502);
  });
  it("GitHubRateLimitError -> 502", () => {
    const err = new GitHubRateLimitError("rate limited", 1000, undefined);
    expect(mapErrorToHttp(err).status).toBe(502);
  });
  it("unknown Error -> 500 with generic message", () => {
    const result = mapErrorToHttp(new Error("boom"));
    expect(result.status).toBe(500);
    expect(result.body.error).toBe("INTERNAL_ERROR");
    expect(result.body.message).toBe("Internal server error");
  });
  it("non-Error unknown value -> 500 with fallback message", () => {
    const result = mapErrorToHttp("string error");
    expect(result.status).toBe(500);
    expect(result.body.message).toBe("Internal server error");
  });
  it("error body contains stable error code and message fields", () => {
    const err = new DomainError("SUBSCRIPTION_CONFLICT", "already subscribed");
    const result = mapErrorToHttp(err);
    expect(result.body).toMatchObject({
      error: "SUBSCRIPTION_CONFLICT",
      message: "already subscribed",
    });
  });
});
