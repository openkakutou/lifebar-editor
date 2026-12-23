import { describe, expect, it } from "vitest";
import { standInSize } from "./stand-in.ts";

describe("standInSize", () => {
  it("is the size that a lifebar's own face scale draws at about 28 view pixels", () => {
    expect(standInSize(1)).toBe(28);
    expect(standInSize(0.56)).toBe(50);
    expect(standInSize(0.25)).toBe(112);
  });

  it("stays within a portrait's real range for a scale that is missing or wild", () => {
    expect(standInSize(0)).toBe(28);
    expect(standInSize(Number.NaN)).toBe(28);
    expect(standInSize(0.01)).toBe(160);
    expect(standInSize(10)).toBe(24);
  });
});
