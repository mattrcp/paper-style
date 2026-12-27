// Every drawn mark of a sheet, in scene coordinates (0..width x 0..height). One mark = one SVG element.
import { clipLineToRect, fmt, perpendicularExtent, seededRandom, workingRect, type Point, type Rect } from "./paper-geometry";
import { PAPER_LIMITS, type PaperParams } from "./paper-values";

export type LineMark = Readonly<{
  group: "cols" | "lines" | "rows";
  id: string;
  index: number; // 0-based inside its group
  kind: "line";
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}>;

export type DotMark = Readonly<{
  col: number; // 0-based
  cx: number;
  cy: number;
  group: "dots";
  id: string;
  index: number; // 0-based among the dots that were kept
  kind: "dot";
  r: number;
  row: number; // 0-based
}>;

export type FiberMark = Readonly<{
  cx: number; // quadratic control point
  cy: number;
  group: "fibers";
  id: string;
  index: number;
  kind: "fiber";
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}>;

export type Mark = DotMark | FiberMark | LineMark;

const rad = (deg: number) => (deg * Math.PI) / 180;
const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** Unit normal of a line direction, flipped so index 0 is the left or top one (reading order). */
function normalFor(angleDeg: number): Point {
  const a = rad(angleDeg);
  let x = -Math.sin(a);
  let y = Math.cos(a);
  if (x < -1e-9 || (Math.abs(x) <= 1e-9 && y < 0)) {
    x = -x;
    y = -y;
  }
  return { x, y };
}

type Axis = Readonly<{ angle: number; extent: number; normal: Point }>;

const axisFor = (rect: Rect, angleDeg: number): Axis => ({ angle: angleDeg, extent: perpendicularExtent(rect, angleDeg), normal: normalFor(angleDeg) });

/** Offsets from the rect centre across the lines: half-pitch placement, or an exact pitch when given. */
function offsets(count: number, extent: number, pitch?: number): number[] {
  return Array.from({ length: count }, (_, i) => (pitch === undefined ? ((i + 0.5) * extent) / count - extent / 2 : (i - (count - 1) / 2) * pitch));
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The rows a Grid or Dots sheet really has: typed, or derived from the columns when Square spacing is on. */
export function effectiveRows(params: PaperParams, width: number, height: number): number {
  const dots = params.type === "dots";
  const typed = dots ? params.dotRows : params.rows;
  if (!params.squareSpacing || (params.type !== "grid" && !dots)) return typed;
  const columns = dots ? params.dotColumns : params.columns;
  const limit = dots ? PAPER_LIMITS.dotRows[1] : PAPER_LIMITS.rows[1];
  const rect = workingRect(params, width, height);
  const pitch = axisFor(rect, params.rotation + 90).extent / columns;
  return clamp(Math.round(axisFor(rect, params.rotation).extent / pitch), 1, limit);
}

/** A full-length line at `offset` across the axis, cut to the working rect. Never dropped: a graze keeps a tiny segment. */
function lineAt(rect: Rect, center: Point, axis: Axis, offset: number): [Point, Point] {
  const px = center.x + axis.normal.x * offset;
  const py = center.y + axis.normal.y * offset;
  const dx = Math.cos(rad(axis.angle));
  const dy = Math.sin(rad(axis.angle));
  const reach = Math.hypot(rect.width, rect.height);
  const cut = clipLineToRect({ x: px - dx * reach, y: py - dy * reach }, { x: px + dx * reach, y: py + dy * reach }, rect, 0);
  if (cut) return cut;
  const p = { x: clamp(px, rect.x, rect.x + rect.width), y: clamp(py, rect.y, rect.y + rect.height) };
  return [p, p];
}

function lineMarks(rect: Rect, center: Point, axis: Axis, group: LineMark["group"], prefix: string, offs: readonly number[]): LineMark[] {
  return offs.map((offset, index) => {
    const [a, b] = lineAt(rect, center, axis, offset);
    return { group, id: `${prefix}-${pad(index + 1, 2)}`, index, kind: "line", x1: a.x, x2: b.x, y1: a.y, y2: b.y };
  });
}

function gridOffsets(params: PaperParams, columns: number, rows: number, rowAxis: Axis, colAxis: Axis): { cols: number[]; rows: number[] } {
  if (!params.squareSpacing) return { cols: offsets(columns, colAxis.extent), rows: offsets(rows, rowAxis.extent) };
  const pitch = colAxis.extent / columns;
  return { cols: offsets(columns, colAxis.extent, pitch), rows: offsets(rows, rowAxis.extent, pitch) };
}

/** Short curved strokes scattered over the working rect. Each stays fully inside it: the centre is inset by the half-chord, and the chord is shortened on a small rect. */
function fiberMarks(params: PaperParams, rect: Rect): FiberMark[] {
  const random = seededRandom(params.fiberSeed + 1);
  const marks: FiberMark[] = [];
  for (let index = 0; index < params.fiberCount; index += 1) {
    const angle = rad(params.rotation + (random() * 2 - 1) * params.fiberSpread);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let length = params.fiberLength * (0.6 + 0.8 * random());
    if (Math.abs(cos) > 1e-9) length = Math.min(length, rect.width / Math.abs(cos));
    if (Math.abs(sin) > 1e-9) length = Math.min(length, rect.height / Math.abs(sin));
    const halfX = (Math.abs(cos) * length) / 2;
    const halfY = (Math.abs(sin) * length) / 2;
    const mx = rect.x + halfX + random() * Math.max(0, rect.width - 2 * halfX);
    const my = rect.y + halfY + random() * Math.max(0, rect.height - 2 * halfY);
    const bend = params.fiberCurl * length * (0.3 + 0.7 * random()) * (random() < 0.5 ? -1 : 1);
    marks.push({
      cx: mx - sin * bend * 2,
      cy: my + cos * bend * 2,
      group: "fibers",
      id: `fiber-${pad(index + 1, 3)}`,
      index,
      kind: "fiber",
      x0: mx - (cos * length) / 2,
      x1: mx + (cos * length) / 2,
      y0: my - (sin * length) / 2,
      y1: my + (sin * length) / 2,
    });
  }
  return marks;
}

/** `M x0 y0 Q cx cy x1 y1`, shifted by the origin. */
export function quadraticPath(mark: FiberMark, originX: number, originY: number): string {
  return `M${fmt(mark.x0 + originX)} ${fmt(mark.y0 + originY)}Q${fmt(mark.cx + originX)} ${fmt(mark.cy + originY)} ${fmt(mark.x1 + originX)} ${fmt(mark.y1 + originY)}`;
}

/** The sheet's marks for the chosen type. */
export function buildMarks(params: PaperParams, width: number, height: number): Mark[] {
  const rect = workingRect(params, width, height);
  const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const rowAxis = axisFor(rect, params.rotation);
  const colAxis = axisFor(rect, params.rotation + 90);

  if (params.type === "lines") {
    return lineMarks(rect, center, rowAxis, "lines", "line", offsets(params.lineCount, rowAxis.extent));
  }

  if (params.type === "grid") {
    const rows = effectiveRows(params, width, height);
    const o = gridOffsets(params, params.columns, rows, rowAxis, colAxis);
    return [...lineMarks(rect, center, colAxis, "cols", "col", o.cols), ...lineMarks(rect, center, rowAxis, "rows", "row", o.rows)];
  }

  if (params.type === "dots") {
    const rows = effectiveRows(params, width, height);
    const o = gridOffsets(params, params.dotColumns, rows, rowAxis, colAxis);
    const marks: DotMark[] = [];
    const eps = 1e-9;
    o.rows.forEach((to, row) => {
      o.cols.forEach((so, col) => {
        const cx = center.x + colAxis.normal.x * so + rowAxis.normal.x * to;
        const cy = center.y + colAxis.normal.y * so + rowAxis.normal.y * to;
        if (cx < rect.x - eps || cx > rect.x + rect.width + eps || cy < rect.y - eps || cy > rect.y + rect.height + eps) return;
        marks.push({ col, cx, cy, group: "dots", id: `dot-${pad(row + 1, 2)}-${pad(col + 1, 2)}`, index: marks.length, kind: "dot", r: params.dotSize / 2, row });
      });
    });
    return marks;
  }

  return fiberMarks(params, rect);
}
