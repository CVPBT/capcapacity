import { describe, expect, it } from "vitest";
import { isManagedDealsEnabled } from "./config";

describe("feature flag dos deals geridos", () => {
  it("está desligada por omissão", () => {
    expect(isManagedDealsEnabled({})).toBe(false);
    expect(isManagedDealsEnabled({ MANAGED_DEALS_ENABLED: "" })).toBe(false);
    expect(isManagedDealsEnabled({ MANAGED_DEALS_ENABLED: "0" })).toBe(false);
    expect(isManagedDealsEnabled({ MANAGED_DEALS_ENABLED: "no" })).toBe(false);
  });

  it("aceita valores verdadeiros sem distinguir maiúsculas", () => {
    for (const value of ["1", "true", "TRUE", "yes", "on", " true "]) {
      expect(isManagedDealsEnabled({ MANAGED_DEALS_ENABLED: value })).toBe(
        true,
      );
    }
  });
});
