// Pure helpers shared by the marks, the torn edge and the writers. No DOM, no canvas.
import type { PaperParams } from "./paper-values";

export type Point = Readonly<{ x: number; y: number }>;
export type Rect = Readonly<{ height: number; width: number; x: number; y: number }>;

const MIN_SPAN = 2;

/** The four paddings that are applied: the typed values while the Padding switch is on, zero on every side while it is off. */
export function effectivePadding(params: PaperParams): Readonly<{ bottom: number; left: number; right: number; top: number }> {
  if (!params.padOn) return { bottom: 0, left: 0, right: 0, top: 0 };
  return { bottom: params.padBottom, left: params.padLeft, right: params.padRight, top: params.padTop };
}

/** The area the pattern lives in: the sheet inset by its four paddings, never smaller than 2 px a side. */
export function workingRect(params: PaperParams, width: number, height: number): Rect {
  const padding = effectivePadding(params);
  const fit = (before: number, after: number, span: number): [number, number] => {
    const room = Math.max(0, span - MIN_SPAN);
    const total = before + after;
    const scale = total > room && total > 0 ? room / total : 1;
    return [before * scale, after * scale];
  };
  const [left, right] = fit(padding.left, padding.right, width);
  const [top, bottom] = fit(padding.top, padding.bottom, height);
  return { height: height - top - bottom, width: width - left - right, x: left, y: top };
}

/** How far the rect reaches across the lines, measured at a right angle to them. 0 deg = horizontal lines. */
export function perpendicularExtent(rect: Rect, rotationDeg: number): number {
  const a = (rotationDeg * Math.PI) / 180;
  return Math.abs(rect.width * Math.sin(a)) + Math.abs(rect.height * Math.cos(a));
}

/** Cuts the segment a-b to the rect (Liang-Barsky). Null when nothing is left or less than minLength (default half a pixel) is. */
export function clipLineToRect(a: Point, b: Point, rect: Rect, minLength = 0.5): [Point, Point] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, a.x - rect.x],
    [dx, rect.x + rect.width - a.x],
    [-dy, a.y - rect.y],
    [dy, rect.y + rect.height - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  const start = { x: a.x + t0 * dx, y: a.y + t0 * dy };
  const end = { x: a.x + t1 * dx, y: a.y + t1 * dy };
  if (Math.hypot(end.x - start.x, end.y - start.y) < minLength) return null;
  return [start, end];
}

/** Small fast seeded generator (mulberry32): the same seed always gives the same sequence in 0..1. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lattice(seed: number, index: number): number {
  let h = (Math.imul(index | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth 1-D value noise in 0..1: random values at whole numbers, eased between them. */
export function valueNoise1d(seed: number, t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const eased = f * f * (3 - 2 * f);
  const a = lattice(seed, i);
  const b = lattice(seed, i + 1);
  return a + (b - a) * eased;
}

/** Two decimals, no trailing zeros, never "-0". Keeps the SVG small and the output stable. */
export function fmt(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded === 0 ? 0 : rounded);
}

/** A closed path through the points, shifted by (originX, originY) so scene coordinates become export coordinates. */
export function polygonPath(points: readonly Point[], originX: number, originY: number): string {
  let d = "";
  points.forEach((p, i) => {
    d += `${i === 0 ? "M" : "L"}${fmt(p.x + originX)} ${fmt(p.y + originY)}`;
  });
  return `${d}Z`;
}
