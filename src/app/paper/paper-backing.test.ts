import { describe, expect, it } from "vitest";

import { backingSize, MAX_BACKING_SIDE } from "./paper-backing";

describe("backingSize", () => {
  it("is one backing pixel per screen pixel at 100% zoom, scale 1, density 1", () => {
    expect(backingSize(2000, 1300, 100, 1, 1)).toEqual({ height: 1300, scale: 1, width: 2000 });
  });

  it("follows zoom, resolution scale and screen density together", () => {
    expect(backingSize(1000, 500, 50, 1, 2)).toEqual({ height: 500, scale: 1, width: 1000 });
    expect(backingSize(1000, 500, 50, 2, 2)).toEqual({ height: 1000, scale: 2, width: 2000 });
    expect(backingSize(1000, 500, 200, 1, 2)).toEqual({ height: 2000, scale: 4, width: 4000 });
  });

  it("never goes past the largest backing side, keeping the shape", () => {
    const huge = backingSize(2000, 1300, 800, 2, 2);
    expect(Math.max(huge.width, huge.height)).toBeLessThanOrEqual(MAX_BACKING_SIDE);
    expect(huge.width).toBe(MAX_BACKING_SIDE);
    expect(huge.width / huge.height).toBeCloseTo(2000 / 1300, 2);
    expect(huge.scale).toBeCloseTo(MAX_BACKING_SIDE / 2000, 6);
  });

  it("stays at least 1 x 1 when zoomed far out", () => {
    const tiny = backingSize(2000, 1300, 1, 1, 1);
    expect(tiny.width).toBeGreaterThanOrEqual(1);
    expect(tiny.height).toBeGreaterThanOrEqual(1);
  });

  it("falls back to 100% zoom, scale 1 and density 1 for nonsense input", () => {
    expect(backingSize(800, 600, Number.NaN, 0, -3)).toEqual({ height: 600, scale: 1, width: 800 });
    expect(backingSize(800, 600, 0, 1, Number.POSITIVE_INFINITY)).toEqual({ height: 600, scale: 1, width: 800 });
  });

  it("has no area when the scene has none", () => {
    expect(backingSize(0, 600, 100, 1, 1)).toEqual({ height: 1, scale: 1, width: 1 });
  });
});
