import { describe, expect, it } from "vitest";

import { workingRect } from "./paper-geometry";
import { buildMarks, effectiveRows, quadraticPath, type DotMark, type FiberMark, type LineMark, type Mark } from "./paper-marks";
import { PAPER_DEFAULTS, type PaperParams } from "./paper-values";

const W = 2000;
const H = 1300;
const params = (over: Partial<PaperParams>): PaperParams => ({ ...PAPER_DEFAULTS, ...over });
const asLines = (marks: Mark[]) => marks as LineMark[];
const asDots = (marks: Mark[]) => marks as DotMark[];
const inside = (x: number, y: number, rect: ReturnType<typeof workingRect>) =>
  x >= rect.x - 1e-6 && x <= rect.x + rect.width + 1e-6 && y >= rect.y - 1e-6 && y <= rect.y + rect.height + 1e-6;

describe("the Padding switch", () => {
  it.each(["lines", "grid", "dots", "fibers"] as const)("draws the same %s with the switch off as with no padding", (type) => {
    const padded = params({ padBottom: 120, padLeft: 80, padOn: false, padRight: 60, padTop: 100, type });
    const bare = params({ padBottom: 0, padLeft: 0, padOn: true, padRight: 0, padTop: 0, type });
    expect(buildMarks(padded, W, H)).toEqual(buildMarks(bare, W, H));
  });
});

describe("Lines", () => {
  it.each([0, 45, 90, 180, -180, 37])("has exactly the line count at rotation %i, each line inside the sheet", (rotation) => {
    const p = params({ lineCount: 18, rotation, type: "lines" });
    const marks = asLines(buildMarks(p, W, H));
    const rect = workingRect(p, W, H);
    expect(marks).toHaveLength(18);
    expect(new Set(marks.map((m) => m.id)).size).toBe(18);
    for (const m of marks) {
      expect(m.group).toBe("lines");
      expect(Math.hypot(m.x2 - m.x1, m.y2 - m.y1)).toBeGreaterThan(1);
      expect(inside(m.x1, m.y1, rect)).toBe(true);
      expect(inside(m.x2, m.y2, rect)).toBe(true);
    }
  });

  it("at rotation 90 places vertical lines at (i + 0.5) * width / count, left to right, with ids line-01...", () => {
    const marks = asLines(buildMarks(params({ lineCount: 18, rotation: 90, type: "lines" }), W, H));
    marks.forEach((m, i) => {
      expect(m.x1).toBeCloseTo(((i + 0.5) * W) / 18, 6);
      expect(m.x2).toBeCloseTo(((i + 0.5) * W) / 18, 6);
      expect(m.index).toBe(i);
      expect(m.id).toBe(`line-${String(i + 1).padStart(2, "0")}`);
    });
    expect(marks[1].x1 - marks[0].x1).toBeCloseTo(W / 18, 6);
  });

  it("at rotation 0 places horizontal lines top to bottom", () => {
    const marks = asLines(buildMarks(params({ lineCount: 13, rotation: 0, type: "lines" }), W, H));
    marks.forEach((m, i) => expect(m.y1).toBeCloseTo(((i + 0.5) * H) / 13, 6));
    expect(marks.every((m, i) => i === 0 || m.y1 > marks[i - 1].y1)).toBe(true);
  });

  it("widens ids past 99 lines", () => {
    const marks = buildMarks(params({ lineCount: 120, type: "lines" }), W, H);
    expect(marks[0].id).toBe("line-01");
    expect(marks[99].id).toBe("line-100");
    expect(new Set(marks.map((m) => m.id)).size).toBe(120);
  });

  it("keeps lines out of the padding", () => {
    const marks = asLines(buildMarks(params({ lineCount: 10, padLeft: 200, rotation: 90, type: "lines" }), W, H));
    expect(Math.min(...marks.map((m) => Math.min(m.x1, m.x2)))).toBeGreaterThanOrEqual(200);
    expect(marks[0].x1).toBeCloseTo(200 + (0.5 * (W - 200)) / 10, 6);
  });

  it.each([0, 45, 90])("keeps the exact count with absurd padding at rotation %i, all numbers finite", (rotation) => {
    const marks = asLines(buildMarks(params({ lineCount: 400, padBottom: 5000, padLeft: 5000, padRight: 5000, padTop: 5000, rotation, type: "lines" }), W, H));
    expect(marks).toHaveLength(400);
    for (const m of marks) for (const v of [m.x1, m.y1, m.x2, m.y2]) expect(Number.isFinite(v)).toBe(true);
  });

  it("builds 400 lines with unique ids, and the same params give identical output", () => {
    const p = params({ lineCount: 400, rotation: 33, type: "lines" });
    const first = buildMarks(p, W, H);
    expect(new Set(first.map((m) => m.id)).size).toBe(400);
    expect(buildMarks(p, W, H)).toEqual(first);
  });
});

describe("Grid", () => {
  it("has the typed number of columns and rows when Square spacing is off", () => {
    const p = params({ columns: 12, rotation: 0, rows: 7, squareSpacing: false, type: "grid" });
    const marks = buildMarks(p, W, H);
    expect(marks.filter((m) => m.group === "cols")).toHaveLength(12);
    expect(marks.filter((m) => m.group === "rows")).toHaveLength(7);
    expect(marks).toHaveLength(19);
    expect(effectiveRows(p, W, H)).toBe(7);
    expect(marks.find((m) => m.group === "cols")!.id).toBe("col-01");
    expect(marks.find((m) => m.group === "rows")!.id).toBe("row-01");
  });

  it("with Square spacing the row gap equals the column gap and Rows follows the sheet height", () => {
    const p = params({ columns: 20, rotation: 0, rows: 3, squareSpacing: true, type: "grid" });
    const marks = asLines(buildMarks(p, W, H));
    const cols = marks.filter((m) => m.group === "cols");
    const rows = marks.filter((m) => m.group === "rows");
    expect(effectiveRows(p, W, H)).toBe(13);
    expect(rows).toHaveLength(13);
    expect(cols[1].x1 - cols[0].x1).toBeCloseTo(100, 6);
    expect(rows[1].y1 - rows[0].y1).toBeCloseTo(100, 6);
    expect(rows[0].y1 + rows[12].y1).toBeCloseTo(H, 6);
  });

  it("caps derived rows at the Grid limit of 200", () => {
    expect(effectiveRows(params({ columns: 200, rotation: 0, squareSpacing: true, type: "grid" }), 100, 5000)).toBe(200);
    expect(effectiveRows(params({ columns: 1, rotation: 0, squareSpacing: true, type: "grid" }), 2000, 100)).toBe(1);
  });

  it("keeps the typed counts at any rotation, inside the sheet", () => {
    const p = params({ columns: 9, rotation: 37, rows: 5, squareSpacing: false, type: "grid" });
    const marks = asLines(buildMarks(p, W, H));
    const rect = workingRect(p, W, H);
    expect(marks.filter((m) => m.group === "cols")).toHaveLength(9);
    expect(marks.filter((m) => m.group === "rows")).toHaveLength(5);
    for (const m of marks) expect(inside(m.x1, m.y1, rect) && inside(m.x2, m.y2, rect)).toBe(true);
  });
});

describe("Dots", () => {
  it("at rotation 0 makes columns x rows dots at the lattice centres with radius dotSize / 2", () => {
    const p = params({ dotColumns: 10, dotRows: 6, dotSize: 6, rotation: 0, squareSpacing: false, type: "dots" });
    const marks = asDots(buildMarks(p, W, H));
    expect(marks).toHaveLength(60);
    for (const m of marks) {
      expect(m.group).toBe("dots");
      expect(m.r).toBe(3);
      expect(m.cx).toBeCloseTo(((m.col + 0.5) * W) / 10, 6);
      expect(m.cy).toBeCloseTo(((m.row + 0.5) * H) / 6, 6);
      expect(m.id).toBe(`dot-${String(m.row + 1).padStart(2, "0")}-${String(m.col + 1).padStart(2, "0")}`);
    }
    expect(marks.map((m) => m.index)).toEqual(Array.from({ length: 60 }, (_, i) => i));
  });

  it("with Square spacing derives the dot rows from the dot columns, capped at 100", () => {
    const p = params({ dotColumns: 40, dotRows: 3, rotation: 0, squareSpacing: true, type: "dots" });
    expect(effectiveRows(p, W, H)).toBe(26);
    expect(asDots(buildMarks(p, W, H))).toHaveLength(40 * 26);
    expect(effectiveRows(params({ dotColumns: 100, rotation: 0, squareSpacing: true, type: "dots" }), 100, 5000)).toBe(100);
  });

  it("at rotation 45 keeps only dots whose centre is inside the sheet, and fills it", () => {
    const p = params({ dotColumns: 12, dotRows: 8, rotation: 45, squareSpacing: false, type: "dots" });
    const marks = asDots(buildMarks(p, W, H));
    const rect = workingRect(p, W, H);
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(inside(m.cx, m.cy, rect)).toBe(true);
    const xs = marks.map((m) => m.cx);
    const ys = marks.map((m) => m.cy);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(W * 0.6);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(H * 0.6);
  });

  it("builds 100 x 100 dots quickly, with 10,000 unique ids", () => {
    const p = params({ dotColumns: 100, dotRows: 100, rotation: 0, squareSpacing: false, type: "dots" });
    const t0 = performance.now();
    const marks = buildMarks(p, W, H);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(marks).toHaveLength(10000);
    expect(new Set(marks.map((m) => m.id)).size).toBe(10000);
    expect(buildMarks(p, W, H)).toEqual(marks);
  });
});

describe("Fibers", () => {
  const fibers = (over: Partial<PaperParams>) => buildMarks(params({ type: "fibers", ...over }), W, H) as FiberMark[];
  const heading = (m: FiberMark) => (Math.atan2(m.y1 - m.y0, m.x1 - m.x0) * 180) / Math.PI;

  it("makes the typed number of fibers with ids fiber-001...", () => {
    const marks = fibers({ fiberCount: 300 });
    expect(marks).toHaveLength(300);
    expect(marks[0].id).toBe("fiber-001");
    expect(marks[299].id).toBe("fiber-300");
    expect(marks.every((m, i) => m.index === i && m.group === "fibers" && m.kind === "fiber")).toBe(true);
    expect(new Set(marks.map((m) => m.id)).size).toBe(300);
  });

  it("repeats for one seed and changes with another", () => {
    expect(fibers({ fiberSeed: 4 })).toEqual(fibers({ fiberSeed: 4 }));
    expect(fibers({ fiberSeed: 4 })).not.toEqual(fibers({ fiberSeed: 5 }));
  });

  it("keeps every fiber centre inside the working rect and every end point within 2 px of it", () => {
    const p = params({ fiberCount: 500, fiberLength: 200, padBottom: 100, padLeft: 150, padRight: 50, padTop: 120, type: "fibers" });
    const rect = workingRect(p, W, H);
    const marks = buildMarks(p, W, H) as FiberMark[];
    expect(marks).toHaveLength(500);
    for (const m of marks) {
      expect(inside((m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2, rect)).toBe(true);
      for (const [x, y] of [[m.x0, m.y0], [m.x1, m.y1]]) {
        expect(x).toBeGreaterThanOrEqual(rect.x - 2);
        expect(x).toBeLessThanOrEqual(rect.x + rect.width + 2);
        expect(y).toBeGreaterThanOrEqual(rect.y - 2);
        expect(y).toBeLessThanOrEqual(rect.y + rect.height + 2);
      }
    }
  });

  it("follows the rotation when Spread is 0 and fans out when Spread is 180", () => {
    for (const m of fibers({ fiberCount: 200, fiberSpread: 0, rotation: 30 })) expect(Math.abs(heading(m) - 30)).toBeLessThan(1);
    const headings = fibers({ fiberCount: 200, fiberSpread: 180 }).map(heading);
    expect(Math.max(...headings) - Math.min(...headings)).toBeGreaterThan(90);
  });

  it("gives longer fibers for a larger Length, and a bent path when Curl is above 0", () => {
    const avg = (marks: FiberMark[]) => marks.reduce((t, m) => t + Math.hypot(m.x1 - m.x0, m.y1 - m.y0), 0) / marks.length;
    expect(avg(fibers({ fiberLength: 200 }))).toBeGreaterThan(avg(fibers({ fiberLength: 50 })) * 2);
    const bend = (m: FiberMark) => Math.hypot(m.cx - (m.x0 + m.x1) / 2, m.cy - (m.y0 + m.y1) / 2);
    expect(fibers({ fiberCurl: 0 }).every((m) => bend(m) < 1e-9)).toBe(true);
    expect(fibers({ fiberCurl: 0.5 }).some((m) => bend(m) > 5)).toBe(true);
  });

  it("builds 3,000 fibers quickly and stays finite on a tiny padded sheet", () => {
    const t0 = performance.now();
    expect(fibers({ fiberCount: 3000 })).toHaveLength(3000);
    expect(performance.now() - t0).toBeLessThan(200);
    const tiny = fibers({ fiberCount: 300, fiberLength: 800, padBottom: 5000, padLeft: 5000, padRight: 5000, padTop: 5000 });
    expect(tiny).toHaveLength(300);
    for (const m of tiny) for (const v of [m.x0, m.y0, m.x1, m.y1, m.cx, m.cy]) expect(Number.isFinite(v)).toBe(true);
  });

  it("writes a quadratic path with one Q, shifted by the origin, two decimals", () => {
    const mark: FiberMark = { cx: 10, cy: 20.456, group: "fibers", id: "fiber-001", index: 0, kind: "fiber", x0: 0, x1: 30, y0: 0, y1: 5 };
    const d = quadraticPath(mark, -1000, -650);
    expect(d).toBe("M-1000 -650Q-990 -629.54 -970 -645");
    expect(d.startsWith("M")).toBe(true);
    expect(d.match(/Q/g)).toHaveLength(1);
  });
});
