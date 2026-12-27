// One sheet: its outline and marks, the Canvas 2D painter (preview, PNG, JPG), grain, and the SVG weight estimate.
import { buildOutline, type Outline } from "./paper-edge";
import { buildMarks, type Mark } from "./paper-marks";
import type { PaperParams } from "./paper-values";

export type Sheet = Readonly<{ height: number; marks: Mark[]; outline: Outline; width: number }>;

export const HEAVY_SVG_BYTES = 200_000;

export function buildSheet(params: PaperParams, width: number, height: number): Sheet {
  return { height, marks: buildMarks(params, width, height), outline: buildOutline(params, width, height), width };
}

// ---- colour and grain -------------------------------------------------------------------------------------------

export function parseHex(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The paper colour moved toward white by `amount` (0..1), as #RRGGBB. Used for the pale rim of a torn edge. */
export function mixToWhite(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex).map((c) => Math.round(c + (255 - c) * amount));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** Noise standard deviation in levels per channel: Grain 50 is the measured 3.5 of the reference sheet. */
export function grainSigma(grain: number): number {
  return (grain / 100) * 7;
}

/** The noise Amount that is painted: the Amount while the Noise switch is on, 0 while it is off (the Amount itself is kept). */
export function noiseAmount(params: Pick<PaperParams, "grain" | "grainOn">): number {
  return params.grainOn ? params.grain : 0;
}

/** Standard deviation of `grainOffset` (a triangular distribution on -1..1). */
export const GRAIN_UNIT_STD = Math.sqrt(2 / 3) / 2;

function hash01(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Deterministic per-pixel noise in -1..1 with mean 0 (the average of two hashes, so it is bell-shaped). */
export function grainOffset(x: number, y: number, seed: number): number {
  return hash01(x, y, seed) + hash01(x, y, seed ^ 0x9e3779b9) - 1;
}

/** RGBA pixels of the paper colour plus the same gray offset on all three channels (std = sigma levels). */
export function buildGrainTile(size: number, base: readonly [number, number, number], sigma: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const gain = sigma / GRAIN_UNIT_STD;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n = sigma === 0 ? 0 : grainOffset(x, y, seed) * gain;
      const i = (y * size + x) * 4;
      out[i] = Math.round(base[0] + n);
      out[i + 1] = Math.round(base[1] + n);
      out[i + 2] = Math.round(base[2] + n);
      out[i + 3] = 255;
    }
  }
  return out;
}

const TILE = 512; // scene units a grain tile covers before it repeats
const tiles = new Map<string, HTMLCanvasElement>();

/** The paper fill with noise baked in, or null with no DOM or no noise (the painter then fills the flat colour). */
function grainFill(context: CanvasRenderingContext2D, params: PaperParams, originX: number, originY: number): CanvasPattern | null {
  const amount = noiseAmount(params);
  if (amount <= 0 || typeof document === "undefined") return null;
  const transform = context.getTransform?.();
  const device = transform && typeof transform.a === "number" ? Math.hypot(transform.a, transform.b) : 1;
  const scale = device >= 1.5 ? 2 : 1; // one tile pixel per device pixel, so exports at 2x keep fine grain
  const key = `${params.paperColor}|${amount}|${params.grainSeed}|${scale}`;
  let tile = tiles.get(key);
  if (!tile) {
    const size = TILE * scale;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext("2d");
    if (!g) return null;
    const image = g.createImageData(size, size);
    image.data.set(buildGrainTile(size, parseHex(params.paperColor), grainSigma(amount), params.grainSeed));
    g.putImageData(image, 0, 0);
    tile = canvas;
    tiles.set(key, tile);
    if (tiles.size > 6) tiles.delete(tiles.keys().next().value as string);
  }
  const pattern = context.createPattern(tile, "repeat");
  if (!pattern) return null;
  pattern.setTransform(new DOMMatrix().translate(originX, originY).scale(1 / scale));
  return pattern;
}

// ---- painter ----------------------------------------------------------------------------------------------------

function trace(context: CanvasRenderingContext2D, points: readonly { x: number; y: number }[], ox: number, oy: number) {
  context.beginPath();
  points.forEach((p, i) => (i === 0 ? context.moveTo(p.x + ox, p.y + oy) : context.lineTo(p.x + ox, p.y + oy)));
  context.closePath();
}

/** Paints the sheet with its top-left at (originX, originY): rim, paper (with grain), then the marks, clipped when torn. */
export function paintSheet(context: CanvasRenderingContext2D, sheet: Sheet, params: PaperParams, originX: number, originY: number): void {
  if (params.paperFill) {
    if (sheet.outline.rim) {
      trace(context, sheet.outline.rim, originX, originY);
      context.fillStyle = mixToWhite(params.paperColor, 0.35);
      context.fill();
    }
    trace(context, sheet.outline.polygon, originX, originY);
    // Bilinear pattern sampling averages neighbouring noise pixels at non-integer scales (2.048 for a 4K export,
    // 1.6 in the preview), cutting the grain to two thirds. Sample the grain nearest-neighbour, for this fill only.
    context.save();
    const grain = grainFill(context, params, originX, originY);
    if (grain) context.imageSmoothingEnabled = false;
    context.fillStyle = grain ?? params.paperColor;
    context.fill();
    context.restore();
  }

  context.save();
  if (sheet.outline.torn) {
    trace(context, sheet.outline.polygon, originX, originY);
    context.clip();
  }
  context.globalAlpha = params.lineOpacity;
  context.strokeStyle = params.lineColor;
  context.fillStyle = params.lineColor;
  context.lineWidth = params.lineWeight;
  context.lineCap = params.type === "fibers" ? "round" : "butt";
  for (const mark of sheet.marks) {
    context.beginPath();
    if (mark.kind === "line") {
      context.moveTo(mark.x1 + originX, mark.y1 + originY);
      context.lineTo(mark.x2 + originX, mark.y2 + originY);
      context.stroke();
    } else if (mark.kind === "dot") {
      context.arc(mark.cx + originX, mark.cy + originY, mark.r, 0, Math.PI * 2);
      context.fill();
    } else {
      context.moveTo(mark.x0 + originX, mark.y0 + originY);
      context.quadraticCurveTo(mark.cx + originX, mark.cy + originY, mark.x1 + originX, mark.y1 + originY);
      context.stroke();
    }
  }
  context.restore();
}

// ---- weight -----------------------------------------------------------------------------------------------------

const BYTES = { dot: 100, fiber: 124, grain: 450, line: 165, outlinePoint: 14, overhead: 800 } as const;

/** About how big the exported SVG file is. Checked against a real export in the SVG tests. */
export function estimateSvgBytes(sheet: Sheet, params: PaperParams): number {
  let bytes: number = BYTES.overhead;
  for (const mark of sheet.marks) bytes += BYTES[mark.kind];
  if (sheet.outline.torn) {
    const points = sheet.outline.polygon.length;
    bytes += points * BYTES.outlinePoint * (params.paperFill ? 2 : 1) + (sheet.outline.rim && params.paperFill ? sheet.outline.rim.length * BYTES.outlinePoint : 0);
  }
  if (noiseAmount(params) > 0 && params.grainInSvg && params.paperFill) bytes += BYTES.grain;
  return bytes;
}

/** "18 marks · ≈ 3 KB" for the badge on the canvas. */
export function formatSheetWeight(sheet: Sheet, params: PaperParams): string {
  const count = sheet.marks.length;
  const bytes = estimateSvgBytes(sheet, params);
  const size = bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${count.toLocaleString("en-US")} ${count === 1 ? "mark" : "marks"} · ≈ ${size}`;
}
