import { type } from "arktype";
import { regex } from "arkregex";
import { DomainError } from "./errors";

export const emailString = type("string.email");

export const githubOwnerSegment = type(
  regex("^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$"),
);

export const githubRepoSegment = type(regex("^[a-zA-Z0-9._-]{1,100}$"));

export const githubFullName = type("string").narrow((raw) => {
  const trimmed = raw.trim();
  if (!trimmed) return false;

  const parts = trimmed.split("/").filter(Boolean);
  if (parts.length !== 2) return false;

  const o = githubOwnerSegment(parts[0]!);
  const n = githubRepoSegment(parts[1]!);
  return !(o instanceof type.errors) && !(n instanceof type.errors);
});

export function assertEmailForListSubscriptions(raw: string): string {
  const email = raw.trim().toLowerCase();
  const out = emailString(email);
  if (out instanceof type.errors) {
    throw new DomainError("INVALID_REQUEST", "Valid email is required");
  }
  return out;
}

export function validationMessageEmail(value: string): string | undefined {
  const v = value.trim();
  if (!v) return "Email is required";

  const out = emailString(v);
  return out instanceof type.errors ? "Enter a valid email" : undefined;
}

export function validationMessageGithubRepo(value: string): string | undefined {
  const v = value.trim();
  if (!v) return "Repository is required";

  const out = githubFullName(v);
  return out instanceof type.errors ? "Use owner/name format" : undefined;
}

export function parseEmailLookup(raw: string): string | undefined {
  const normalized = raw.trim().toLowerCase();
  const out = emailString(normalized);
  return out instanceof type.errors ? undefined : out;
}
