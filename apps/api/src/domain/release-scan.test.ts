import { describe, expect, it } from "vite-plus/test";
import { decideReleaseScan } from "./release-scan";
describe("decideReleaseScan", () => {
  it("no releases => noop", () => {
    expect(
      decideReleaseScan({
        lastSeenTag: null,
        latestTag: null,
      }),
    ).toEqual({ action: "noop", reason: "no_releases" });
  });
  it("baseline when never seen", () => {
    expect(
      decideReleaseScan({
        lastSeenTag: null,
        latestTag: "v1.0.0",
      }),
    ).toEqual({ action: "baseline", tag: "v1.0.0" });
  });
  it("unchanged tag => noop", () => {
    expect(
      decideReleaseScan({
        lastSeenTag: "v1.0.0",
        latestTag: "v1.0.0",
      }),
    ).toEqual({ action: "noop", reason: "unchanged" });
  });
  it("new tag => notify", () => {
    expect(
      decideReleaseScan({
        lastSeenTag: "v1.0.0",
        latestTag: "v1.1.0",
      }),
    ).toEqual({ action: "notify", fromTag: "v1.0.0", toTag: "v1.1.0" });
  });
});
