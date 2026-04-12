export type DomainErrorCode =
  | "INVALID_REPOSITORY_FORMAT"
  | "INVALID_REQUEST"
  | "REPOSITORY_NOT_FOUND"
  | "SUBSCRIPTION_CONFLICT"
  | "SUBSCRIPTION_NOT_FOUND";

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}
