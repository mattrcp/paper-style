// The sheet's outline: the straight frame, or a torn ("ripped paper") edge with an optional lighter rim.
//
// A torn side is a graph over its own axis, so it cannot cross itself. Two torn sides meet at ONE shared corner point
// (x from the vertical side's bite, y from the horizontal side's bite). Every side's bite is then held inside a
// 0.9-slope cone from each of its two corner points: the two cones at a corner (|dy| <= 0.9 dx and |dx| <= 0.9 dy)
// only meet at the corner itself, so neighbouring sides never cross, and bites are capped at 22% of the shorter
// side, so opposite sides never meet. The rim runs through the same routine with smaller bites but the paper's
// corner points, so it always encloses the paper (it narrows to nothing at each torn corner).
import { seededRandom, valueNoise1d, type Point } from "./paper-geometry";
import type { PaperParams } from "./paper-values";

export type Outline = Readonly<{ polygon: Point[]; rim: Point[] | null; torn: boolean }>;

const SPACING = 4; // px between samples along a side
const MAX_SEGMENTS = 400; // per side
const CONE = 0.9;
const MAX_SHARE = 0.22; // of the shorter side
const EPS = 0.01;

type Side = 0 | 1 | 2 | 3; // top (left to right), right (down), bottom (right to left), left (up)
type Profile = Readonly<{ positions: number[]; raw: number[] }>;

const SIDE_LENGTH = (side: Side, width: number, height: number) => (side % 2 === 0 ? width : height);

function profile(params: PaperParams, side: Side, length: number, amplitude: number, seedOffset: number): Profile {
  const segments = Math.min(MAX_SEGMENTS, Math.max(2, Math.ceil(length / SPACING)));
  const cell = 600 / params.detail; // px per wobble of the slowest layer
  const base = params.edgeSeed * 101 + side * 13 + seedOffset;
  const jitter = seededRandom(base + 9);
  const positions: number[] = [];
  const raw: number[] = [];
  for (let k = 0; k <= segments; k += 1) {
    const p = (k * length) / segments;
    const n1 = valueNoise1d(base + 1, p / cell);
    const n2 = valueNoise1d(base + 2, (p * 2.7) / cell);
    const n3 = valueNoise1d(base + 3, (p * 7) / cell);
    const bite = amplitude * (0.55 * n1 + 0.3 * n2 + 0.15 * n3) + (jitter() - 0.5) * 0.08 * amplitude;
    positions.push(p);
    raw.push(Math.min(amplitude, Math.max(0, bite)));
  }
  return { positions, raw };
}

/** The rim's bites: the paper's bites made smaller by 0.4..1 x Rim width, so the lighter strip peeks out. */
function rimProfile(params: PaperParams, paper: Profile, side: Side): Profile {
  const cell = 600 / params.detail;
  const base = params.edgeSeed * 101 + side * 13 + 5000;
  const raw = paper.raw.map((bite, k) => Math.max(0, bite - params.rimWidth * (0.4 + 0.6 * valueNoise1d(base, (paper.positions[k] * 2) / cell))));
  return { positions: paper.positions, raw };
}

/** Holds a bite inside the slope cones of both corner points; a and b are the distances to them along the side. */
function inCones(raw: number, v1: number, a: number, v2: number, b: number): number {
  const lo = Math.max(v1 - CONE * a, v2 - CONE * b);
  const hi = Math.min(v1 + CONE * a, v2 + CONE * b);
  return Math.min(hi, Math.max(lo, raw));
}

/**
 * The outline through `bites`. The four corner points always come from `paper`, so the rim and the paper share them
 * and keep the same samples; the cone clamp is monotone, so smaller rim bites can only move points outward.
 */
function assemble(width: number, height: number, bites: readonly (Profile | null)[], paper: readonly (Profile | null)[]): Point[] {
  const first = (side: Side) => paper[side]?.raw[0] ?? 0;
  const last = (side: Side) => {
    const raw = paper[side]?.raw;
    return raw ? raw[raw.length - 1] : 0;
  };
  const tl = { x: last(3), y: first(0) };
  const tr = { x: width - first(1), y: last(0) };
  const br = { x: width - last(1), y: height - first(2) };
  const bl = { x: first(3), y: height - last(2) };
  const out: Point[] = [tl];

  const top = bites[0];
  if (top) {
    for (let k = 1; k < top.raw.length - 1; k += 1) {
      const x = top.positions[k];
      if (x <= tl.x + EPS || x >= tr.x - EPS) continue;
      out.push({ x, y: inCones(top.raw[k], tl.y, x - tl.x, tr.y, tr.x - x) });
    }
  }
  out.push(tr);

  const right = bites[1];
  if (right) {
    for (let k = 1; k < right.raw.length - 1; k += 1) {
      const y = right.positions[k];
      if (y <= tr.y + EPS || y >= br.y - EPS) continue;
      out.push({ x: width - inCones(right.raw[k], width - tr.x, y - tr.y, width - br.x, br.y - y), y });
    }
  }
  out.push(br);

  const bottom = bites[2];
  if (bottom) {
    for (let k = 1; k < bottom.raw.length - 1; k += 1) {
      const x = width - bottom.positions[k];
      if (x >= br.x - EPS || x <= bl.x + EPS) continue;
      out.push({ x, y: height - inCones(bottom.raw[k], height - br.y, br.x - x, height - bl.y, x - bl.x) });
    }
  }
  out.push(bl);

  const left = bites[3];
  if (left) {
    for (let k = 1; k < left.raw.length - 1; k += 1) {
      const y = height - left.positions[k];
      if (y >= bl.y - EPS || y <= tl.y + EPS) continue;
      out.push({ x: inCones(left.raw[k], bl.x, bl.y - y, tl.x, y - tl.y), y });
    }
  }
  return out;
}

export function buildOutline(params: PaperParams, width: number, height: number): Outline {
  const flags = [params.tornTop, params.tornRight, params.tornBottom, params.tornLeft];
  const amplitude = Math.min(params.roughness, MAX_SHARE * Math.min(width, height));
  if (!params.torn || !flags.some(Boolean) || amplitude < 0.01) {
    return { polygon: [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }], rim: null, torn: false };
  }
  const paper = ([0, 1, 2, 3] as const).map((side) => (flags[side] ? profile(params, side, SIDE_LENGTH(side, width, height), amplitude, 0) : null));
  const polygon = assemble(width, height, paper, paper);
  const rim = params.rimWidth > 0 ? assemble(width, height, paper.map((p, side) => (p ? rimProfile(params, p, side as Side) : null)), paper) : null;
  return { polygon, rim, torn: true };
}
