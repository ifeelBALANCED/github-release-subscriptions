import { DomainError, type DomainErrorCode, RepositoryParseError } from "../domain/index";
import { GitHubIntegrationError } from "../infra/github/index";

export type HttpErrorBody = {
  error: string;
  message: string;
};

export function mapErrorToHttp(err: unknown): {
  status: number;
  body: HttpErrorBody;
} {
  if (err instanceof RepositoryParseError) {
    return {
      status: 400,
      body: { error: err.code, message: err.message },
    };
  }

  if (err instanceof DomainError) {
    const status = domainStatus(err.code);
    return {
      status,
      body: { error: err.code, message: err.message },
    };
  }

  if (err instanceof GitHubIntegrationError) {
    if (err.status === 404) {
      return {
        status: 404,
        body: { error: "REPOSITORY_NOT_FOUND", message: "GitHub repository was not found" },
      };
    }
    return {
      status: 502,
      body: { error: "GITHUB_ERROR", message: err.message },
    };
  }

  return {
    status: 500,
    body: { error: "INTERNAL_ERROR", message: "Internal server error" },
  };
}

function domainStatus(code: DomainErrorCode): number {
  switch (code) {
    case "INVALID_REPOSITORY_FORMAT":
    case "INVALID_REQUEST":
      return 400;
    case "REPOSITORY_NOT_FOUND":
      return 404;
    case "SUBSCRIPTION_CONFLICT":
      return 409;
    case "SUBSCRIPTION_NOT_FOUND":
      return 404;
    default:
      return 500;
  }
}
