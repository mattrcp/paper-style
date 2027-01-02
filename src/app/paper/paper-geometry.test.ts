import { describe, expect, it } from "vitest";

import { clipLineToRect, effectivePadding, fmt, perpendicularExtent, polygonPath, seededRandom, valueNoise1d, workingRect } from "./paper-geometry";
import { PAPER_DEFAULTS, type PaperParams } from "./paper-values";

const params = (over: Partial<PaperParams>): PaperParams => ({ ...PAPER_DEFAULTS, ...over });

describe("workingRect", () => {
  it("insets the frame by the padding", () => {
    const rect = workingRect(params({ padBottom: 100, padLeft: 100, padRight: 100, padTop: 100 }), 2000, 1300);
    expect(rect).toEqual({ height: 1100, width: 1800, x: 100, y: 100 });
  });

  it("ignores all four paddings while the Padding switch is off", () => {
    const rect = workingRect(params({ padBottom: 100, padLeft: 100, padOn: false, padRight: 100, padTop: 100 }), 2000, 1300);
    expect(rect).toEqual({ height: 1300, width: 2000, x: 0, y: 0 });
  });

  it("is the whole frame with no padding", () => {
    expect(workingRect(params({}), 2000, 1300)).toEqual({ height: 1300, width: 2000, x: 0, y: 0 });
  });

  it("keeps at least 2 px on each axis when the padding is too big", () => {
    const rect = workingRect(params({ padBottom: 700, padTop: 700, padLeft: 5000, padRight: 5000 }), 2000, 1300);
    for (const v of Object.values(rect)) expect(Number.isFinite(v)).toBe(true);
    expect(rect.height).toBeGreaterThanOrEqual(2);
    expect(rect.width).toBeGreaterThanOrEqual(2);
    expect(rect.y + rect.height).toBeLessThanOrEqual(1300 + 1e-9);
    expect(rect.x + rect.width).toBeLessThanOrEqual(2000 + 1e-9);
  });
});

describe("effectivePadding", () => {
  const padded = { padBottom: 30, padLeft: 40, padRight: 20, padTop: 10 };
  it("is the four paddings while the switch is on", () => {
    expect(effectivePadding(params({ ...padded, padOn: true }))).toEqual({ bottom: 30, left: 40, right: 20, top: 10 });
  });
  it("is zero on every side while the switch is off", () => {
    expect(effectivePadding(params({ ...padded, padOn: false }))).toEqual({ bottom: 0, left: 0, right: 0, top: 0 });
  });
});

describe("perpendicularExtent", () => {
  const rect = { height: 1300, width: 2000, x: 0, y: 0 };
  it("is the height for horizontal lines and the width for vertical ones", () => {
    expect(perpendicularExtent(rect, 0)).toBeCloseTo(1300, 9);
    expect(perpendicularExtent(rect, 90)).toBeCloseTo(2000, 9);
    expect(perpendicularExtent(rect, -90)).toBeCloseTo(2000, 9);
  });
  it("covers the rotated bounds at 45 degrees", () => {
    expect(perpendicularExtent(rect, 45)).toBeCloseTo((2000 + 1300) / Math.SQRT2, 9);
  });
});

describe("clipLineToRect", () => {
  const rect = { height: 100, width: 200, x: 10, y: 20 };
  const close = (got: ReturnType<typeof clipLineToRect>, want: [number, number, number, number]) => {
    expect(got).not.toBeNull();
    const [a, b] = got!;
    expect([a.x, a.y, b.x, b.y].map((v, i) => Math.abs(v - want[i]) < 1e-9)).toEqual([true, true, true, true]);
  };
  it("cuts a long horizontal line at the rect edges", () => {
    close(clipLineToRect({ x: -500, y: 50 }, { x: 900, y: 50 }, rect), [10, 50, 210, 50]);
  });
  it("keeps a line that is already inside", () => {
    close(clipLineToRect({ x: 20, y: 30 }, { x: 40, y: 60 }, rect), [20, 30, 40, 60]);
  });
  it("cuts a diagonal line at the rect edges", () => {
    close(clipLineToRect({ x: -90, y: -70 }, { x: 310, y: 330 }, rect), [10, 30, 100, 120]);
  });
  it("returns null for a line fully outside", () => {
    expect(clipLineToRect({ x: -50, y: 0 }, { x: -50, y: 500 }, rect)).toBeNull();
  });
  it("returns null for a corner graze shorter than half a pixel", () => {
    expect(clipLineToRect({ x: 0, y: 30.2 }, { x: 30.2, y: 0 }, rect)).toBeNull();
  });
  it("keeps that graze when the caller allows a zero minimum length", () => {
    const got = clipLineToRect({ x: 0, y: 30.2 }, { x: 30.2, y: 0 }, rect, 0);
    expect(got).not.toBeNull();
    const [a, b] = got!;
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(0);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.5);
  });
});

describe("seededRandom and valueNoise1d", () => {
  it("repeats for one seed and differs for another", () => {
    const run = (seed: number) => {
      const r = seededRandom(seed);
      return [r(), r(), r(), r(), r()];
    };
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
    for (const v of run(7)) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThan(1);
  });

  it("noise stays in 0..1, repeats, and is continuous", () => {
    let maxStep = 0;
    for (let i = 0; i < 1000; i++) {
      const t = i * 0.37;
      const a = valueNoise1d(5, t);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      expect(valueNoise1d(5, t)).toBe(a);
      maxStep = Math.max(maxStep, Math.abs(valueNoise1d(5, t + 0.001) - a));
    }
    expect(maxStep).toBeLessThan(0.05);
    expect(valueNoise1d(5, 3.3)).not.toBe(valueNoise1d(6, 3.3));
  });
});

describe("polygonPath and fmt", () => {
  it("writes a closed path shifted by the origin", () => {
    expect(polygonPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }], -1000, -650)).toBe("M-1000 -650L-990 -650L-990 -645Z");
  });
  it("rounds to two decimals and drops trailing zeros", () => {
    expect(fmt(1.236)).toBe("1.24");
    expect(fmt(2)).toBe("2");
    expect(fmt(0.1 + 0.2)).toBe("0.3");
    expect(fmt(-0.001)).toBe("0");
  });
});
