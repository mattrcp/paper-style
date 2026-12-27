import { describe, expect, it } from "vitest";

import { buildOutline } from "./paper-edge";
import type { Point } from "./paper-geometry";
import { PAPER_DEFAULTS, PAPER_LIMITS, type PaperParams } from "./paper-values";

const W = 2000;
const H = 1300;
const params = (over: Partial<PaperParams>): PaperParams => ({ ...PAPER_DEFAULTS, ...over });
const torn = (over: Partial<PaperParams> = {}) => params({ torn: true, tornBottom: true, tornLeft: true, tornRight: true, tornTop: true, ...over });

const orient = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const properCross = (p1: Point, p2: Point, p3: Point, p4: Point) => {
  const d1 = orient(p3, p4, p1);
  const d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3);
  const d4 = orient(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
};
function isSimple(poly: readonly Point[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i += 1) {
    if (Math.hypot(poly[i].x - poly[(i + 1) % n].x, poly[i].y - poly[(i + 1) % n].y) < 1e-9) return false;
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      if (properCross(poly[i], poly[i + 1], poly[j], poly[(j + 1) % n])) return false;
    }
  }
  return true;
}
const area = (poly: readonly Point[]) => poly.reduce((t, p, i) => t + (p.x * poly[(i + 1) % poly.length].y - poly[(i + 1) % poly.length].x * p.y), 0) / 2;
function inside(poly: readonly Point[], p: Point): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
function distanceToBoundary(poly: readonly Point[], p: Point): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}

describe("buildOutline: straight", () => {
  const corners = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
  it("is exactly the four corners with no rim when Torn edge is off", () => {
    expect(buildOutline(params({ torn: false }), W, H)).toEqual({ polygon: corners, rim: null, torn: false });
  });
  it("is straight when Torn edge is on but no side is chosen, or Roughness is 0", () => {
    expect(buildOutline(params({ torn: true, tornBottom: false, tornLeft: false, tornRight: false, tornTop: false }), W, H)).toEqual({ polygon: corners, rim: null, torn: false });
    expect(buildOutline(torn({ roughness: 0 }), W, H).torn).toBe(false);
  });
});

describe("buildOutline: torn", () => {
  it("tearing only the bottom keeps the other three sides on the frame, and bites up by 0..Roughness", () => {
    const p = params({ roughness: 80, torn: true, tornBottom: true, tornLeft: false, tornRight: false, tornTop: false });
    const outline = buildOutline(p, W, H);
    expect(outline.torn).toBe(true);
    let moved = 0;
    for (const pt of outline.polygon) {
      const onFrame = pt.y === 0 || pt.x === 0 || pt.x === W;
      if (onFrame) continue;
      expect(pt.y).toBeLessThanOrEqual(H);
      expect(pt.y).toBeGreaterThanOrEqual(H - 80 - 1e-9);
      if (pt.y < H) moved += 1;
    }
    expect(moved).toBeGreaterThan(10);
    expect(outline.polygon.filter((pt) => pt.y === 0)).toHaveLength(2);
  });

  it("repeats for one seed and changes with another", () => {
    expect(buildOutline(torn(), W, H)).toEqual(buildOutline(torn(), W, H));
    expect(buildOutline(torn({ edgeSeed: 2 }), W, H)).not.toEqual(buildOutline(torn({ edgeSeed: 3 }), W, H));
  });

  it("never bites deeper than 22% of the shorter side, however big Roughness is", () => {
    const outline = buildOutline(torn({ roughness: PAPER_LIMITS.roughness[1] }), W, H);
    const cap = 0.22 * H + 1e-9;
    for (const pt of outline.polygon) expect(Math.min(pt.x, W - pt.x, pt.y, H - pt.y)).toBeLessThanOrEqual(cap);
    const side = (keep: (pt: Point) => boolean, bite: (pt: Point) => number) => Math.max(...outline.polygon.filter(keep).map(bite));
    expect(side((pt) => pt.x > 0.3 * W && pt.x < 0.7 * W && pt.y < H / 2, (pt) => pt.y)).toBeLessThanOrEqual(cap);
    expect(side((pt) => pt.x > 0.3 * W && pt.x < 0.7 * W && pt.y > H / 2, (pt) => H - pt.y)).toBeLessThanOrEqual(cap);
    expect(side((pt) => pt.y > 0.3 * H && pt.y < 0.7 * H && pt.x < W / 2, (pt) => pt.x)).toBeLessThanOrEqual(cap);
    expect(side((pt) => pt.y > 0.3 * H && pt.y < 0.7 * H && pt.x > W / 2, (pt) => W - pt.x)).toBeLessThanOrEqual(cap);
  });

  it("stays a clean shape with every side torn at maximum Roughness on a 120 x 80 canvas, for many seeds and details", () => {
    for (let seed = 0; seed < 25; seed += 1) {
      for (const detail of [1, 16, 100]) {
        const outline = buildOutline(torn({ detail, edgeSeed: seed, roughness: PAPER_LIMITS.roughness[1], rimWidth: 80 }), 120, 80);
        for (const poly of [outline.polygon, outline.rim!]) {
          for (const pt of poly) {
            expect(pt.x).toBeGreaterThanOrEqual(-1e-9);
            expect(pt.x).toBeLessThanOrEqual(120 + 1e-9);
            expect(pt.y).toBeGreaterThanOrEqual(-1e-9);
            expect(pt.y).toBeLessThanOrEqual(80 + 1e-9);
          }
          expect(isSimple(poly), `seed ${seed} detail ${detail}`).toBe(true);
          expect(area(poly)).toBeGreaterThan(120 * 80 * 0.4);
        }
      }
    }
  });

  it("keeps the same on the full canvas with a mix of sides", () => {
    for (const sides of [{ tornBottom: true, tornLeft: false, tornRight: false, tornTop: true }, { tornBottom: false, tornLeft: true, tornRight: true, tornTop: false }, { tornBottom: true, tornLeft: true, tornRight: false, tornTop: false }]) {
      for (let seed = 0; seed < 10; seed += 1) {
        const outline = buildOutline(torn({ ...sides, edgeSeed: seed, roughness: 300 }), W, H);
        expect(isSimple(outline.polygon)).toBe(true);
        expect(isSimple(outline.rim!)).toBe(true);
      }
    }
  });

  it("uses at most 400 points a side on the 2000 x 1300 canvas", () => {
    const outline = buildOutline(torn(), W, H);
    expect(outline.polygon.length).toBeLessThanOrEqual(4 * 400);
    expect(outline.polygon.length).toBeGreaterThan(4 * 100);
  });
});

describe("buildOutline: rim", () => {
  it("is null when Rim width is 0", () => {
    expect(buildOutline(torn({ rimWidth: 0 }), W, H).rim).toBeNull();
  });

  it("sits at or outside the paper edge: no rim point is inside the paper, and every paper point is inside or on the rim", () => {
    const mixes = [{}, { tornBottom: false, tornLeft: false }, { tornRight: false, tornTop: false }, { tornBottom: false, tornLeft: false, tornRight: false }];
    for (const mix of mixes) {
      for (let seed = 0; seed < 30; seed += 1) {
        const outline = buildOutline(torn({ ...mix, detail: 10 + seed * 3, edgeSeed: seed, rimWidth: 12, roughness: 40 + seed * 10 }), W, H);
        const rim = outline.rim!;
        expect(rim).not.toBeNull();
        for (const pt of rim) expect(!inside(outline.polygon, pt) || distanceToBoundary(outline.polygon, pt) < 1e-6, `rim point in paper, seed ${seed}`).toBe(true);
        for (const pt of outline.polygon) expect(inside(rim, pt) || distanceToBoundary(rim, pt) < 1e-6, `paper point outside rim, seed ${seed}`).toBe(true);
      }
    }
  });

  it("is a visibly different shape from the paper edge", () => {
    const outline = buildOutline(torn({ rimWidth: 12 }), W, H);
    expect(area(outline.rim!)).toBeGreaterThan(area(outline.polygon));
  });
});
