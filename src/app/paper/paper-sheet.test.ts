import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GRAIN_UNIT_STD,
  HEAVY_SVG_BYTES,
  buildGrainTile,
  buildSheet,
  estimateSvgBytes,
  formatSheetWeight,
  grainOffset,
  grainSigma,
  mixToWhite,
  noiseAmount,
  paintSheet,
  parseHex,
} from "./paper-sheet";
import { PAPER_DEFAULTS, PAPER_PRESETS, readPaperParams, type PaperParams } from "./paper-values";

const W = 2000;
const H = 1300;
const params = (over: Partial<PaperParams>): PaperParams => ({ ...PAPER_DEFAULTS, grain: 0, ...over });

type Call = [name: string, args: unknown[]];
function recorder() {
  const calls: Call[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (target, prop: string) => (prop in target ? target[prop] : (...args: unknown[]) => void calls.push([prop, args])),
    set: (target, prop: string, value) => {
      target[prop] = value;
      calls.push([`set:${prop}`, [value]]);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { calls, ctx };
}
const names = (calls: Call[]) => calls.map(([name]) => name);
const paint = (p: PaperParams, ox = 0, oy = 0) => {
  const { calls, ctx } = recorder();
  paintSheet(ctx, buildSheet(p, W, H), p, ox, oy);
  return calls;
};

describe("buildSheet", () => {
  it("is deep-equal for the same input and carries the outline and marks", () => {
    const p = params({ type: "lines" });
    const sheet = buildSheet(p, W, H);
    expect(buildSheet(p, W, H)).toEqual(sheet);
    expect(sheet.width).toBe(W);
    expect(sheet.height).toBe(H);
    expect(sheet.marks).toHaveLength(19);
    expect(sheet.outline.torn).toBe(false);
  });
});

describe("paintSheet", () => {
  it("clips to the torn outline before the first mark is stroked", () => {
    const calls = names(paint(params({ rimWidth: 6, torn: true, type: "lines" })));
    expect(calls).toContain("clip");
    expect(calls.indexOf("clip")).toBeLessThan(calls.indexOf("stroke"));
  });

  it("never clips a straight sheet", () => {
    expect(names(paint(params({ torn: false, type: "lines" })))).not.toContain("clip");
  });

  it("fills the rim (lighter) and then the paper (its colour) when torn, in that order", () => {
    const calls = paint(params({ paperColor: "#398CF4", rimWidth: 6, torn: true, type: "lines" }));
    const beforeMarks = calls.slice(0, names(calls).indexOf("clip"));
    expect(beforeMarks.filter(([n]) => n === "set:fillStyle").map(([, a]) => a[0])).toEqual([mixToWhite("#398CF4", 0.35), "#398CF4"]);
    expect(names(beforeMarks).filter((n) => n === "fill")).toHaveLength(2);
  });

  it("fills nothing when Paper fill is off, even when torn, but still clips the marks", () => {
    const calls = names(paint(params({ paperFill: false, rimWidth: 6, torn: true, type: "lines" })));
    expect(calls).not.toContain("fill");
    expect(calls).toContain("clip");
    expect(calls).toContain("stroke");
  });

  it("shifts the first line's moveTo by the origin", () => {
    const first = (ox: number, oy: number) => paint(params({ paperFill: false, rotation: 90, type: "lines" }), ox, oy).find(([n]) => n === "moveTo")![1] as number[];
    const [x0, y0] = first(0, 0);
    const [x1, y1] = first(10, -4);
    expect(x0).toBeCloseTo(((0.5) * W) / 19, 6);
    expect(x1 - x0).toBeCloseTo(10, 9);
    expect(y1 - y0).toBeCloseTo(-4, 9);
  });

  it("strokes each line on its own with the line colour, weight and opacity", () => {
    const calls = paint(params({ lineColor: "#0065ED", lineCount: 7, lineOpacity: 0.35, lineWeight: 3, type: "lines" }));
    expect(names(calls).filter((n) => n === "stroke")).toHaveLength(7);
    const set = (name: string) => calls.filter(([n]) => n === `set:${name}`).map(([, a]) => a[0]);
    expect(set("strokeStyle")).toContain("#0065ED");
    expect(set("lineWidth")).toContain(3);
    expect(set("globalAlpha")).toContain(0.35);
  });

  it("draws dots as filled circles and fibers as quadratic strokes", () => {
    const dots = names(paint(params({ dotColumns: 5, dotRows: 4, paperFill: false, squareSpacing: false, type: "dots" })));
    expect(dots.filter((n) => n === "arc")).toHaveLength(20);
    expect(dots.filter((n) => n === "fill")).toHaveLength(20);
    const fibers = names(paint(params({ fiberCount: 9, paperFill: false, type: "fibers" })));
    expect(fibers.filter((n) => n === "quadraticCurveTo")).toHaveLength(9);
    expect(fibers.filter((n) => n === "stroke")).toHaveLength(9);
  });

  it("falls back to a flat paper colour when grain is on but there is no DOM to build the grain in", () => {
    const calls = paint({ ...params({ type: "lines" }), grain: 80 });
    expect(calls.filter(([n]) => n === "set:fillStyle").map(([, a]) => a[0])).toContain(PAPER_DEFAULTS.paperColor);
    expect(names(calls)).not.toContain("createPattern");
  });
});

describe("paintSheet grain sampling", () => {
  afterEach(() => vi.unstubAllGlobals());

  // A canvas pattern fill is bilinear by default; at export scales like 2.048 or a 1.6 preview that smooths the noise
  // down to about two thirds of the intended std. The grain must be sampled nearest-neighbour, and only for that fill.
  it("fills the paper with the grain pattern nearest-neighbour, inside its own save and restore", () => {
    class Matrix {
      scale() { return this; }
      translate() { return this; }
    }
    vi.stubGlobal("DOMMatrix", Matrix);
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }), height: 0, width: 0 }),
    });
    const { calls, ctx } = recorder();
    (ctx as unknown as Record<string, unknown>).createPattern = () => ({ setTransform: () => undefined });
    (ctx as unknown as Record<string, unknown>).getTransform = () => ({ a: 2.048, b: 0 });
    const p = { ...params({ type: "lines" }), grain: 50 };
    paintSheet(ctx, buildSheet(p, W, H), p, 0, 0);

    const paperFill = calls.findIndex(([n]) => n === "fill");
    expect(paperFill).toBeGreaterThan(0);
    const before = calls.slice(0, paperFill);
    const smoothing = before.map(([n, a], i) => ({ a, i, n })).filter((c) => c.n === "set:imageSmoothingEnabled");
    expect(smoothing).toHaveLength(1);
    expect(smoothing[0]!.a).toEqual([false]);
    expect(before.map(([n]) => n).lastIndexOf("save")).toBeLessThan(smoothing[0]!.i);
    const nextSave = calls.findIndex(([n], i) => i > paperFill && n === "save");
    expect(calls.slice(paperFill, nextSave).map(([n]) => n)).toContain("restore");
    // the marks are stroked after the restore, so they keep the normal smoothing
    expect(calls.filter(([n]) => n === "set:imageSmoothingEnabled")).toHaveLength(1);
  });

  it("paints a flat paper colour when Noise is switched off, even with an Amount set", () => {
    class Matrix {
      scale() { return this; }
      translate() { return this; }
    }
    vi.stubGlobal("DOMMatrix", Matrix);
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }), height: 0, width: 0 }),
    });
    const { calls, ctx } = recorder();
    let patterns = 0;
    (ctx as unknown as Record<string, unknown>).createPattern = () => {
      patterns += 1;
      return { setTransform: () => undefined };
    };
    (ctx as unknown as Record<string, unknown>).getTransform = () => ({ a: 2.048, b: 0 });
    const p = { ...params({ type: "lines" }), grain: 50, grainOn: false };
    paintSheet(ctx, buildSheet(p, W, H), p, 0, 0);
    expect(patterns).toBe(0);
    expect(calls.filter(([n]) => n === "set:imageSmoothingEnabled")).toHaveLength(0);
    const paperFill = calls.findIndex(([n]) => n === "fill");
    const fillStyles = calls.slice(0, paperFill).filter(([n]) => n === "set:fillStyle");
    expect(fillStyles.at(-1)![1]).toEqual(["#398CF4"]);
  });
});

describe("noiseAmount", () => {
  it("is the Amount while Noise is on and 0 while it is off", () => {
    expect(noiseAmount({ grain: 40, grainOn: true })).toBe(40);
    expect(noiseAmount({ grain: 40, grainOn: false })).toBe(0);
    expect(noiseAmount({ grain: 0, grainOn: true })).toBe(0);
  });
});

describe("grain", () => {
  it("maps Grain 0..100 to a noise std of 0..7 levels (Blue Notebook's 50 is the measured 3.5)", () => {
    expect(grainSigma(0)).toBe(0);
    expect(grainSigma(50)).toBe(3.5);
    expect(grainSigma(100)).toBe(7);
  });

  it("grainOffset is deterministic, within -1..1, averages near 0, and changes with the seed", () => {
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < 100000; i += 1) {
      const v = grainOffset(i % 317, Math.floor(i / 317), 5);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
      sum += v;
      sumSq += v * v;
    }
    expect(Math.abs(sum / 100000)).toBeLessThan(0.01);
    expect(Math.sqrt(sumSq / 100000)).toBeCloseTo(GRAIN_UNIT_STD, 1);
    expect(grainOffset(3, 4, 5)).toBe(grainOffset(3, 4, 5));
    expect(grainOffset(3, 4, 5)).not.toBe(grainOffset(3, 4, 6));
  }, 30_000);

  it("buildGrainTile makes paper colour + gray noise with the asked std per channel, repeatable per seed", () => {
    const size = 128;
    const base: [number, number, number] = [57, 140, 150];
    const tile = buildGrainTile(size, base, 3.5, 1);
    expect(tile).toHaveLength(size * size * 4);
    const stats = [0, 1, 2].map((c) => {
      let sum = 0;
      let sumSq = 0;
      for (let i = 0; i < size * size; i += 1) {
        const d = tile[i * 4 + c] - base[c];
        sum += d;
        sumSq += d * d;
      }
      const mean = sum / (size * size);
      return { mean, std: Math.sqrt(sumSq / (size * size) - mean * mean) };
    });
    for (const s of stats) {
      expect(Math.abs(s.mean)).toBeLessThan(0.3);
      expect(s.std).toBeGreaterThan(3.5 * 0.9);
      expect(s.std).toBeLessThan(3.5 * 1.1);
    }
    expect(tile[3]).toBe(255);
    expect(buildGrainTile(size, base, 3.5, 1)).toEqual(tile);
    expect(buildGrainTile(size, base, 3.5, 2)).not.toEqual(tile);
    expect(tile[0] - base[0]).toBe(tile[1] - base[1]);
  });

  it("buildGrainTile with no noise is exactly the paper colour, and never leaves 0..255 on extreme colours", () => {
    const flat = buildGrainTile(8, [10, 20, 30], 0, 1);
    for (let i = 0; i < 64; i += 1) expect([flat[i * 4], flat[i * 4 + 1], flat[i * 4 + 2], flat[i * 4 + 3]]).toEqual([10, 20, 30, 255]);
    const white = buildGrainTile(64, [255, 255, 255], 7, 1);
    expect(Math.max(...white)).toBe(255);
    expect(Math.min(...buildGrainTile(64, [0, 0, 0], 7, 1))).toBe(0);
  });
});

describe("colour helpers", () => {
  it("parses #RRGGBB and mixes toward white", () => {
    expect(parseHex("#398CF4")).toEqual([57, 140, 244]);
    expect(mixToWhite("#000000", 0.5)).toBe("#808080");
    expect(mixToWhite("#FFFFFF", 0.35)).toBe("#FFFFFF");
  });
});

describe("estimateSvgBytes and formatSheetWeight", () => {
  const bytes = (over: Partial<PaperParams>) => {
    const p = params(over);
    return estimateSvgBytes(buildSheet(p, W, H), p);
  };

  it("lands in the measured range for 400 lines and for 100 x 100 dots", () => {
    expect(bytes({ lineCount: 400, rotation: 90, type: "lines" })).toBeGreaterThan(50_000);
    expect(bytes({ lineCount: 400, rotation: 90, type: "lines" })).toBeLessThan(90_000);
    const dots = bytes({ dotColumns: 100, dotRows: 100, rotation: 0, squareSpacing: false, type: "dots" });
    expect(dots).toBeGreaterThan(700_000);
    expect(dots).toBeLessThan(1_100_000);
  });

  it("grows with torn outlines and grain, and flags heavy sheets", () => {
    const base = bytes({ lineCount: 10, type: "lines" });
    expect(bytes({ lineCount: 10, torn: true, type: "lines" })).toBeGreaterThan(base);
    expect(estimateSvgBytes(buildSheet(params({ type: "lines" }), W, H), { ...params({ type: "lines" }), grain: 50 })).toBeGreaterThan(base);
    const sheet = buildSheet(params({ lineCount: 10, type: "lines" }), W, H);
    const withNoise = (over: Partial<PaperParams>) => estimateSvgBytes(sheet, { ...params({ lineCount: 10, type: "lines" }), grain: 50, ...over });
    expect(withNoise({ grainOn: true })).toBeGreaterThan(base);
    expect(withNoise({ grainOn: false })).toBe(base);
    expect(HEAVY_SVG_BYTES).toBe(200_000);
  });

  it("formats the mark count and a KB or MB size", () => {
    const small = params({ type: "lines" });
    expect(formatSheetWeight(buildSheet(small, W, H), small)).toMatch(/^19 marks · ≈ \d+ KB$/);
    const one = params({ lineCount: 1, type: "lines" });
    expect(formatSheetWeight(buildSheet(one, W, H), one)).toMatch(/^1 mark · ≈ \d+ KB$/);
    const heavy = params({ dotColumns: 100, dotRows: 100, rotation: 0, squareSpacing: false, type: "dots" });
    expect(formatSheetWeight(buildSheet(heavy, W, H), heavy)).toMatch(/^10,000 marks · ≈ \d\.\d MB$/);
  });

  it("works for every preset", () => {
    for (const values of Object.values(PAPER_PRESETS)) {
      const p = readPaperParams(values);
      const sheet = buildSheet(p, W, H);
      expect(sheet.marks.length).toBeGreaterThan(0);
      expect(estimateSvgBytes(sheet, p)).toBeGreaterThan(500);
    }
  });
});
