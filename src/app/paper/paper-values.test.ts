import { describe, expect, it } from "vitest";

import { PAPER_CANVAS, PAPER_DEFAULTS, PAPER_LIMITS, PAPER_PRESETS, PAPER_TARGETS as T, readPaperParams } from "./paper-values";

describe("readPaperParams", () => {
  it("falls back to the Blue Notebook defaults when no control has a value", () => {
    expect(readPaperParams({})).toEqual(PAPER_DEFAULTS);
    expect(PAPER_DEFAULTS).toMatchObject({
      grain: 50,
      lineColor: "#0065ED",
      lineCount: 19,
      lineOpacity: 0.35,
      lineWeight: 3,
      paperColor: "#398CF4",
      paperFill: true,
      rotation: 90,
      torn: false,
      type: "lines",
    });
  });

  it("uses the canvas size from the reference image", () => {
    expect(PAPER_CANVAS).toEqual({ height: 1300, width: 2000 });
  });

  it("clamps typed counts to their hard limits, Grid and Dots separately", () => {
    expect(readPaperParams({ [T.lineCount]: 9999 }).lineCount).toBe(400);
    expect(readPaperParams({ [T.lineCount]: -4 }).lineCount).toBe(1);
    expect(readPaperParams({ [T.columns]: 500 }).columns).toBe(200);
    expect(readPaperParams({ [T.rows]: 500 }).rows).toBe(200);
    expect(readPaperParams({ [T.dotColumns]: 500 }).dotColumns).toBe(100);
    expect(readPaperParams({ [T.dotRows]: 500 }).dotRows).toBe(100);
    expect(readPaperParams({ [T.fiberCount]: 99999 }).fiberCount).toBe(3000);
    expect(readPaperParams({ [T.padTop]: -5 }).padTop).toBe(0);
    expect(readPaperParams({ [T.lineCount]: 12.7 }).lineCount).toBe(13);
  });

  it("ignores values of the wrong type and unknown options", () => {
    const params = readPaperParams({ [T.lineCount]: "x", [T.torn]: "yes", [T.type]: "stars", [T.paperColor]: 5, [T.codeFormat]: "pdf" });
    expect(params.lineCount).toBe(PAPER_DEFAULTS.lineCount);
    expect(params.torn).toBe(PAPER_DEFAULTS.torn);
    expect(params.type).toBe("lines");
    expect(params.paperColor).toBe(PAPER_DEFAULTS.paperColor);
    expect(params.codeFormat).toBe(PAPER_DEFAULTS.codeFormat);
  });

  it("exposes the hard limits the schema declares", () => {
    expect(PAPER_LIMITS.lineCount).toEqual([1, 400]);
    expect(PAPER_LIMITS.columns).toEqual([1, 200]);
    expect(PAPER_LIMITS.dotColumns).toEqual([1, 100]);
    expect(PAPER_LIMITS.fiberCount).toEqual([1, 3000]);
  });
});

describe("PAPER_PRESETS", () => {
  const looks = Object.keys(T).filter((key) => key !== "codeFormat" && key !== "codeAnimation" && key !== "copyCode" && key !== "copyEdge" && key !== "copyPattern" && key !== "presets" && key !== "background" && key !== "includeBackground");
  const names = ["blueNotebook", "ruled", "rippedNotebook", "graph", "blueprint", "dotCanvas", "kraftFiber", "handmade"] as const;

  it("has the eight looks", () => {
    expect(Object.keys(PAPER_PRESETS).sort()).toEqual([...names].sort());
  });

  it("writes every look target, and never the code or backdrop targets", () => {
    for (const name of names) {
      const keys = Object.keys(PAPER_PRESETS[name]).sort();
      expect(keys, name).toEqual(looks.map((key) => T[key as keyof typeof T]).sort());
    }
  });

  it("reads back to the type each preset declares", () => {
    const type = (name: (typeof names)[number]) => readPaperParams(PAPER_PRESETS[name]).type;
    expect(names.map(type)).toEqual(["lines", "lines", "lines", "grid", "grid", "dots", "fibers", "fibers"]);
  });

  it("Blue Notebook is the defaults", () => {
    expect(readPaperParams(PAPER_PRESETS.blueNotebook)).toEqual(PAPER_DEFAULTS);
  });

  it("Ripped Notebook tears the top and left only, with a margin and a rim", () => {
    const p = readPaperParams(PAPER_PRESETS.rippedNotebook);
    expect([p.torn, p.tornTop, p.tornLeft, p.tornRight, p.tornBottom]).toEqual([true, true, true, false, false]);
    expect(p.padLeft).toBeGreaterThan(0);
    expect(p.rimWidth).toBeGreaterThan(0);
  });

  it("Dot Canvas uses square spacing, Kraft Fiber tears the bottom only, Handmade all four sides", () => {
    expect(readPaperParams(PAPER_PRESETS.dotCanvas).squareSpacing).toBe(true);
    const kraft = readPaperParams(PAPER_PRESETS.kraftFiber);
    expect([kraft.torn, kraft.tornBottom, kraft.tornTop, kraft.tornLeft, kraft.tornRight]).toEqual([true, true, false, false, false]);
    const hand = readPaperParams(PAPER_PRESETS.handmade);
    expect([hand.torn, hand.tornTop, hand.tornRight, hand.tornBottom, hand.tornLeft]).toEqual([true, true, true, true, true]);
  });
});

describe("the Noise switch", () => {
  it("has its own target, is on by default, and falls back to on when missing or invalid", () => {
    expect(T.grainOn).toBe("grain.on");
    expect(PAPER_DEFAULTS.grainOn).toBe(true);
    expect(readPaperParams({}).grainOn).toBe(true);
    expect(readPaperParams({ "grain.on": false }).grainOn).toBe(false);
    expect(readPaperParams({ "grain.on": "no" }).grainOn).toBe(true);
  });

  it("keeps the Amount while the switch is off, so switching back on restores it", () => {
    const p = readPaperParams({ "grain.amount": 40, "grain.on": false });
    expect([p.grain, p.grainOn]).toEqual([40, false]);
  });

  it("is turned on by every preset", () => {
    for (const [name, values] of Object.entries(PAPER_PRESETS)) expect(values["grain.on"], name).toBe(true);
  });
});

describe("the Padding switch", () => {
  it("has its own target, is on by default, and falls back to on when missing or invalid", () => {
    expect(T.padOn).toBe("sheet.padOn");
    expect(PAPER_DEFAULTS.padOn).toBe(true);
    expect(readPaperParams({}).padOn).toBe(true);
    expect(readPaperParams({ "sheet.padOn": false }).padOn).toBe(false);
    expect(readPaperParams({ "sheet.padOn": 0 }).padOn).toBe(true);
  });

  it("keeps the four paddings while the switch is off, so switching back on restores them", () => {
    const p = readPaperParams({ "sheet.padBottom": 50, "sheet.padLeft": 60, "sheet.padOn": false, "sheet.padRight": 40, "sheet.padTop": 30 });
    expect([p.padTop, p.padRight, p.padBottom, p.padLeft, p.padOn]).toEqual([30, 40, 50, 60, false]);
  });

  it("is turned on by every preset", () => {
    for (const [name, values] of Object.entries(PAPER_PRESETS)) expect(values["sheet.padOn"], name).toBe(true);
  });
});
