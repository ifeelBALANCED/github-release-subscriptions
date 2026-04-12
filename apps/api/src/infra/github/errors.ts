export class GitHubIntegrationError extends Error {
  readonly status: number;
  readonly requestId: string | undefined;
  constructor(message: string, status: number, requestId: string | undefined) {
    super(message);
    this.name = "GitHubIntegrationError";
    this.status = status;
    this.requestId = requestId;
  }
}
export class GitHubRateLimitError extends GitHubIntegrationError {
  readonly retryAfterMs: number | null;
  constructor(message: string, retryAfterMs: number | null, requestId: string | undefined) {
    super(message, 429, requestId);
    this.name = "GitHubRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}
