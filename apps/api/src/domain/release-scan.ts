export type ReleaseScanInput = {
  lastSeenTag: string | null;
  latestTag: string | null;
};

export type ReleaseScanDecision =
  | { action: "noop"; reason: "no_releases" }
  | { action: "noop"; reason: "unchanged" }
  | { action: "baseline"; tag: string }
  | { action: "notify"; fromTag: string; toTag: string };

export function decideReleaseScan(input: ReleaseScanInput): ReleaseScanDecision {
  if (input.latestTag === null) {
    return { action: "noop", reason: "no_releases" };
  }
  if (input.lastSeenTag === null) {
    return { action: "baseline", tag: input.latestTag };
  }
  if (input.lastSeenTag === input.latestTag) {
    return { action: "noop", reason: "unchanged" };
  }

  return {
    action: "notify",
    fromTag: input.lastSeenTag,
    toTag: input.latestTag,
  };
}
