// Targets, defaults, hard limits, presets and the typed reader for every Paper Style control.

export type PaperType = "lines" | "grid" | "dots" | "fibers";
export type CodeFormat = "html" | "react";
export type CodeAnimation = "none" | "fade" | "draw";
export type PresetValue = string | number | boolean;

/** Same size as the reference sheet (2000 x 1300). */
export const PAPER_CANVAS = { height: 1300, width: 2000 } as const;

/** Every control's state key. The keys are the PaperParams field names. */
export const PAPER_TARGETS = {
  background: "appearance.background",
  codeAnimation: "code.animation",
  codeFormat: "code.format",
  columns: "pattern.columns",
  copyCode: "code.copy",
  copyEdge: "edge.copy",
  copyPattern: "pattern.copy",
  detail: "edge.detail",
  dotColumns: "pattern.dotColumns",
  dotRows: "pattern.dotRows",
  dotSize: "pattern.dotSize",
  edgeSeed: "edge.seed",
  fiberCount: "pattern.fiberCount",
  fiberCurl: "pattern.fiberCurl",
  fiberLength: "pattern.fiberLength",
  fiberSeed: "pattern.fiberSeed",
  fiberSpread: "pattern.fiberSpread",
  grain: "grain.amount",
  grainInSvg: "grain.inSvg",
  grainOn: "grain.on",
  grainSeed: "grain.seed",
  includeBackground: "export.includeBackground",
  lineColor: "color.line",
  lineCount: "pattern.lineCount",
  lineOpacity: "color.lineOpacity",
  lineWeight: "pattern.lineWeight",
  padBottom: "sheet.padBottom",
  padLeft: "sheet.padLeft",
  padOn: "sheet.padOn",
  padRight: "sheet.padRight",
  padTop: "sheet.padTop",
  paperColor: "color.paper",
  paperFill: "color.paperFill",
  presets: "style.presets",
  rimWidth: "edge.rimWidth",
  roughness: "edge.roughness",
  rotation: "sheet.rotation",
  rows: "pattern.rows",
  squareSpacing: "pattern.squareSpacing",
  torn: "edge.torn",
  tornBottom: "edge.tornBottom",
  tornLeft: "edge.tornLeft",
  tornRight: "edge.tornRight",
  tornTop: "edge.tornTop",
  type: "style.type",
} as const;

/** Hard limits [min, max]. Counts can be typed past the slider's visible end, up to these. */
export const PAPER_LIMITS = {
  columns: [1, 200],
  detail: [1, 100],
  dotColumns: [1, 100],
  dotRows: [1, 100],
  dotSize: [1, 80],
  fiberCount: [1, 3000],
  fiberCurl: [0, 1],
  fiberLength: [10, 800],
  fiberSeed: [0, 9999],
  fiberSpread: [0, 180],
  grain: [0, 100],
  edgeSeed: [0, 9999],
  grainSeed: [0, 9999],
  lineCount: [1, 400],
  lineOpacity: [0, 1],
  lineWeight: [0.25, 40],
  padding: [0, 2000],
  rimWidth: [0, 80],
  roughness: [0, 600],
  rotation: [-180, 180],
  rows: [1, 200],
} as const satisfies Record<string, readonly [number, number]>;

export type PaperParams = Readonly<{
  codeAnimation: CodeAnimation;
  codeFormat: CodeFormat;
  columns: number; // Grid: columns, 1..200
  detail: number; // torn edge: how jagged, 1..100
  dotColumns: number; // Dots: columns, 1..100
  dotRows: number; // Dots: rows, 1..100
  dotSize: number; // Dots: diameter in px
  edgeSeed: number;
  fiberCount: number;
  fiberCurl: number; // 0..1, share of the length the middle bulges
  fiberLength: number; // px
  fiberSeed: number;
  fiberSpread: number; // degrees either side of the rotation
  grain: number; // 0..100; noise std = grain / 100 * 7 levels per channel
  grainInSvg: boolean;
  grainOn: boolean; // the Noise switch: off keeps the Amount but paints no noise
  grainSeed: number;
  lineColor: string;
  lineCount: number; // Lines: 1..400
  lineOpacity: number; // 0..1
  lineWeight: number; // px at canvas size
  padBottom: number;
  padLeft: number;
  padOn: boolean; // the Padding switch: off keeps the four paddings but applies none of them
  padRight: number;
  padTop: number;
  paperColor: string;
  paperFill: boolean;
  rimWidth: number; // px; 0 turns the rim off
  roughness: number; // px the tear bites in (capped at 22% of the shorter side when built)
  rotation: number; // degrees; 0 = horizontal lines, 90 = vertical
  rows: number; // Grid: rows, 1..200
  squareSpacing: boolean; // Grid and Dots: rows follow columns so every gap is equal
  torn: boolean;
  tornBottom: boolean;
  tornLeft: boolean;
  tornRight: boolean;
  tornTop: boolean;
  type: PaperType;
}>;

/** Blue Notebook: the reference sheet, measured (19 lines 107.6 px apart, 3 px wide, grain std 3.6). */
export const PAPER_DEFAULTS: PaperParams = {
  codeAnimation: "draw",
  codeFormat: "html",
  columns: 20,
  detail: 16,
  dotColumns: 40,
  dotRows: 26,
  dotSize: 4,
  edgeSeed: 1,
  fiberCount: 600,
  fiberCurl: 0.3,
  fiberLength: 80,
  fiberSeed: 1,
  fiberSpread: 180,
  grain: 50,
  grainInSvg: true,
  grainOn: true,
  grainSeed: 1,
  lineColor: "#0065ED",
  lineCount: 19,
  lineOpacity: 0.35,
  lineWeight: 3,
  padBottom: 0,
  padLeft: 0,
  padOn: true,
  padRight: 0,
  padTop: 0,
  paperColor: "#398CF4",
  paperFill: true,
  rimWidth: 8,
  roughness: 40,
  rotation: 90,
  rows: 14,
  squareSpacing: true,
  torn: false,
  tornBottom: true,
  tornLeft: true,
  tornRight: true,
  tornTop: true,
  type: "lines",
};

type Kind =
  | { kind: "boolean" }
  | { kind: "color" }
  | { kind: "enum"; options: readonly string[] }
  | { kind: "number"; limit: readonly [number, number]; whole: boolean };

const number = (limit: readonly [number, number], whole = true): Kind => ({ kind: "number", limit, whole });
const L = PAPER_LIMITS;

const SPEC: Record<keyof PaperParams, Kind> = {
  codeAnimation: { kind: "enum", options: ["none", "fade", "draw"] },
  codeFormat: { kind: "enum", options: ["html", "react"] },
  columns: number(L.columns),
  detail: number(L.detail),
  dotColumns: number(L.dotColumns),
  dotRows: number(L.dotRows),
  dotSize: number(L.dotSize, false),
  edgeSeed: number(L.edgeSeed),
  fiberCount: number(L.fiberCount),
  fiberCurl: number(L.fiberCurl, false),
  fiberLength: number(L.fiberLength),
  fiberSeed: number(L.fiberSeed),
  fiberSpread: number(L.fiberSpread),
  grain: number(L.grain),
  grainInSvg: { kind: "boolean" },
  grainOn: { kind: "boolean" },
  grainSeed: number(L.grainSeed),
  lineColor: { kind: "color" },
  lineCount: number(L.lineCount),
  lineOpacity: number(L.lineOpacity, false),
  lineWeight: number(L.lineWeight, false),
  padBottom: number(L.padding),
  padLeft: number(L.padding),
  padOn: { kind: "boolean" },
  padRight: number(L.padding),
  padTop: number(L.padding),
  paperColor: { kind: "color" },
  paperFill: { kind: "boolean" },
  rimWidth: number(L.rimWidth),
  roughness: number(L.roughness),
  rotation: number(L.rotation),
  rows: number(L.rows),
  squareSpacing: { kind: "boolean" },
  torn: { kind: "boolean" },
  tornBottom: { kind: "boolean" },
  tornLeft: { kind: "boolean" },
  tornRight: { kind: "boolean" },
  tornTop: { kind: "boolean" },
  type: { kind: "enum", options: ["lines", "grid", "dots", "fibers"] },
};

const KEYS = Object.keys(SPEC) as (keyof PaperParams)[];

function read(spec: Kind, raw: unknown, fallback: unknown): unknown {
  switch (spec.kind) {
    case "boolean":
      return typeof raw === "boolean" ? raw : fallback;
    case "color":
      return typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : fallback;
    case "enum":
      return typeof raw === "string" && spec.options.includes(raw) ? raw : fallback;
    case "number": {
      if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
      const value = Math.min(spec.limit[1], Math.max(spec.limit[0], raw));
      return spec.whole ? Math.round(value) : value;
    }
  }
}

/** The typed settings from the stored control values; anything missing or invalid falls back to the default. */
export function readPaperParams(values: Readonly<Record<string, unknown>>): PaperParams {
  const out: Record<string, unknown> = {};
  for (const key of KEYS) out[key] = read(SPEC[key], values[PAPER_TARGETS[key]], PAPER_DEFAULTS[key]);
  return out as PaperParams;
}

const CODE_KEYS = new Set<keyof PaperParams>(["codeAnimation", "codeFormat"]);

/** A full look: every look target, none of the code or backdrop targets. */
function look(overrides: Partial<PaperParams>): Record<string, PresetValue> {
  const merged: PaperParams = { ...PAPER_DEFAULTS, ...overrides };
  const out: Record<string, PresetValue> = {};
  for (const key of KEYS) if (!CODE_KEYS.has(key)) out[PAPER_TARGETS[key]] = merged[key];
  return out;
}

const RULED = {
  grain: 25,
  lineColor: "#6E8FBF",
  lineCount: 26,
  lineOpacity: 0.7,
  lineWeight: 2,
  padBottom: 50,
  padTop: 90,
  paperColor: "#FBF7EE",
  rotation: 0,
} as const satisfies Partial<PaperParams>;

export const PAPER_PRESETS = {
  blueNotebook: look({}),
  blueprint: look({ columns: 40, grain: 40, lineColor: "#BEE6FF", lineOpacity: 0.55, lineWeight: 1.5, paperColor: "#0F3C8A", rotation: 0, squareSpacing: true, type: "grid" }),
  dotCanvas: look({ dotColumns: 50, dotSize: 3.5, grain: 15, lineColor: "#B4B8C2", lineOpacity: 1, paperColor: "#F4F4F6", rotation: 0, squareSpacing: true, type: "dots" }),
  graph: look({ columns: 30, grain: 20, lineColor: "#6EA8D8", lineOpacity: 0.8, lineWeight: 1.5, paperColor: "#FFFFFF", rotation: 0, squareSpacing: true, type: "grid" }),
  handmade: look({ detail: 22, fiberCount: 1200, fiberCurl: 0.5, fiberLength: 70, fiberSpread: 180, grain: 75, lineColor: "#8A7A66", lineOpacity: 0.45, lineWeight: 0.8, padBottom: 60, padLeft: 60, padRight: 60, padTop: 60, paperColor: "#F2EBDD", rimWidth: 6, roughness: 36, rotation: 0, torn: true, tornBottom: true, tornLeft: true, tornRight: true, tornTop: true, type: "fibers" }),
  kraftFiber: look({ detail: 18, edgeSeed: 3, fiberCount: 900, fiberCurl: 0.35, fiberLength: 90, fiberSpread: 180, grain: 60, lineColor: "#5A3A1E", lineOpacity: 0.35, lineWeight: 1, paperColor: "#C9A472", rimWidth: 10, roughness: 60, rotation: 0, torn: true, tornBottom: true, tornLeft: false, tornRight: false, tornTop: false, type: "fibers" }),
  rippedNotebook: look({ ...RULED, detail: 14, edgeSeed: 7, grain: 35, padLeft: 140, rimWidth: 8, roughness: 40, torn: true, tornBottom: false, tornLeft: true, tornRight: false, tornTop: true }),
  ruled: look({ ...RULED }),
} as const satisfies Record<string, Record<string, PresetValue>>;

export type PaperPresetName = keyof typeof PAPER_PRESETS;
