// The sheet as a plain tree of SVG nodes: one element per line, dot or fiber, each with its own id for animating.
// The runtime's vector renderer and the Copy code builder both turn this tree into real SVG, so they cannot disagree.
import { effectivePadding, fmt, polygonPath } from "./paper-geometry";
import { quadraticPath, type DotMark, type FiberMark, type LineMark } from "./paper-marks";
import { grainSigma, mixToWhite, noiseAmount, type Sheet } from "./paper-sheet";
import type { PaperParams } from "./paper-values";

export type SvgNode = { attrs: Record<string, string>; children?: SvgNode[]; name: string };

/**
 * Standard deviation (0..1) of the red channel feTurbulence produces at baseFrequency 0.9, one octave. Measured by
 * rasterizing the filter in Chromium: Grain 50 (intended std 3.5 levels) came out at 2.444 with 0.15, so 0.15 * 2.444 / 3.5.
 */
export const SVG_GRAIN_NOISE_STD = 0.1047;

const node = (name: string, attrs: Record<string, string>, children?: SvgNode[]): SvgNode => (children ? { attrs, children, name } : { attrs, name });
const pad = (n: number, width: number) => String(n).padStart(width, "0");
const fmt4 = (n: number) => String(Math.round(n * 10000) / 10000);

function grainFilter(params: PaperParams): SvgNode {
  const gain = grainSigma(noiseAmount(params)) / 255 / SVG_GRAIN_NOISE_STD;
  return node("filter", { "color-interpolation-filters": "sRGB", height: "100%", id: "paper-grain-filter", width: "100%", x: "0", y: "0" }, [
    node("feTurbulence", { baseFrequency: "0.9", numOctaves: "1", result: "noise", seed: String(params.grainSeed), type: "fractalNoise" }),
    node("feColorMatrix", { in: "noise", result: "gray", type: "matrix", values: "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1" }),
    node("feComposite", { in: "SourceGraphic", in2: "gray", k1: "0", k2: "1", k3: fmt4(gain), k4: fmt4(-gain / 2), operator: "arithmetic" }),
  ]);
}

function lineNode(mark: LineMark, params: PaperParams, ox: number, oy: number): SvgNode {
  return node("line", {
    class: mark.group === "cols" ? "paper-col" : mark.group === "rows" ? "paper-row" : "paper-line",
    "data-index": String(mark.index),
    id: mark.id,
    pathLength: "1",
    stroke: params.lineColor,
    "stroke-opacity": fmt(params.lineOpacity),
    "stroke-width": fmt(params.lineWeight),
    x1: fmt(mark.x1 + ox),
    x2: fmt(mark.x2 + ox),
    y1: fmt(mark.y1 + oy),
    y2: fmt(mark.y2 + oy),
  });
}

function patternAttrs(params: PaperParams, id: string, count: number): Record<string, string> {
  const applied = effectivePadding(params);
  return {
    class: "paper-group",
    "data-count": String(count),
    "data-padding": `${applied.top} ${applied.right} ${applied.bottom} ${applied.left}`,
    "data-rotation": String(params.rotation),
    "data-type": params.type,
    id,
  };
}

function patternNodes(sheet: Sheet, params: PaperParams, ox: number, oy: number): SvgNode[] {
  const marks = sheet.marks;
  if (params.type === "lines") {
    return [node("g", patternAttrs(params, "paper-lines", marks.length), (marks as LineMark[]).map((m) => lineNode(m, params, ox, oy)))];
  }
  if (params.type === "grid") {
    const lines = marks as LineMark[];
    const group = (kind: "cols" | "rows") => {
      const own = lines.filter((m) => m.group === kind);
      return node("g", { class: "paper-group", "data-count": String(own.length), id: `paper-${kind}` }, own.map((m) => lineNode(m, params, ox, oy)));
    };
    return [node("g", patternAttrs(params, "paper-grid", lines.length), [group("cols"), group("rows")])];
  }
  if (params.type === "dots") {
    const dots = marks as DotMark[];
    const rows: SvgNode[] = [];
    let current: { row: number; nodes: SvgNode[] } | null = null;
    for (const dot of dots) {
      if (!current || current.row !== dot.row) {
        current = { nodes: [], row: dot.row };
        rows.push(node("g", { class: "paper-dot-row", "data-row": String(dot.row), id: `dot-row-${pad(dot.row + 1, 2)}` }, current.nodes));
      }
      current.nodes.push(node("circle", { class: "paper-dot", "data-col": String(dot.col), "data-row": String(dot.row), cx: fmt(dot.cx + ox), cy: fmt(dot.cy + oy), id: dot.id, r: fmt(dot.r) }));
    }
    return [node("g", { ...patternAttrs(params, "paper-dots", dots.length), fill: params.lineColor, "fill-opacity": fmt(params.lineOpacity) }, rows)];
  }
  const fibers = marks as FiberMark[];
  return [
    node("g", { ...patternAttrs(params, "paper-fibers", fibers.length), fill: "none", stroke: params.lineColor, "stroke-linecap": "round", "stroke-opacity": fmt(params.lineOpacity), "stroke-width": fmt(params.lineWeight) },
      fibers.map((f) => node("path", { class: "paper-fiber", "data-index": String(f.index), d: quadraticPath(f, ox, oy), id: f.id, pathLength: "1" }))),
  ];
}

/** The paper shape: the lighter rim under the outline when there is a rim, then the outline in the paper color. */
function paperNodes(sheet: Sheet, params: PaperParams, ox: number, oy: number): SvgNode[] {
  const out: SvgNode[] = [];
  if (sheet.outline.rim) out.push(node("path", { d: polygonPath(sheet.outline.rim, ox, oy), fill: mixToWhite(params.paperColor, 0.35), id: "paper-rim" }));
  out.push(node("path", { d: polygonPath(sheet.outline.polygon, ox, oy), fill: params.paperColor, id: "paper-sheet" }));
  return out;
}

const clipDefs = (sheet: Sheet, ox: number, oy: number): SvgNode => node("clipPath", { id: "paper-clip" }, [node("path", { d: polygonPath(sheet.outline.polygon, ox, oy) })]);

/** Just the paper shape, whatever the Paper fill switch says: no marks, no noise, no clip. Used by Copy ripped edge. */
export function buildPaperShapeNodes(sheet: Sheet, params: PaperParams, originX: number, originY: number): SvgNode[] {
  return paperNodes(sheet, params, originX, originY);
}

/** Just the marks, cut to the ripped edge when there is one: no paper, no noise, whatever the Paper fill switch says. Used by Copy pattern. */
export function buildPatternOnlyNodes(sheet: Sheet, params: PaperParams, originX: number, originY: number): SvgNode[] {
  const marks = patternNodes(sheet, params, originX, originY);
  if (!sheet.outline.torn) return marks;
  return [node("defs", {}, [clipDefs(sheet, originX, originY)]), node("g", { "clip-path": "url(#paper-clip)", id: "paper-content" }, marks)];
}

/** The whole sheet at (originX, originY): defs, rim, paper, grain, then the marks (inside the clip group when torn). */
export function buildSvgNodes(sheet: Sheet, params: PaperParams, originX: number, originY: number): SvgNode[] {
  const torn = sheet.outline.torn;
  const grain = params.paperFill && noiseAmount(params) > 0 && params.grainInSvg;
  const out: SvgNode[] = [];

  const defs: SvgNode[] = [];
  if (torn) defs.push(clipDefs(sheet, originX, originY));
  if (grain) defs.push(grainFilter(params));
  if (defs.length > 0) out.push(node("defs", {}, defs));

  if (params.paperFill) out.push(...paperNodes(sheet, params, originX, originY));

  const content: SvgNode[] = [];
  if (grain) {
    content.push(node("rect", { fill: params.paperColor, filter: "url(#paper-grain-filter)", height: fmt(sheet.height), id: "paper-grain", width: fmt(sheet.width), x: fmt(originX), y: fmt(originY) }));
  }
  content.push(...patternNodes(sheet, params, originX, originY));

  if (torn) out.push(node("g", { "clip-path": "url(#paper-clip)", id: "paper-content" }, content));
  else out.push(...content);
  return out;
}

const escapeAttr = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The tree as compact SVG markup (no whitespace between elements). */
export function serializeSvg(nodes: readonly SvgNode[]): string {
  return nodes
    .map((n) => {
      const attrs = Object.entries(n.attrs).map(([key, value]) => ` ${key}="${escapeAttr(value)}"`).join("");
      return n.children && n.children.length > 0 ? `<${n.name}${attrs}>${serializeSvg(n.children)}</${n.name}>` : `<${n.name}${attrs}/>`;
    })
    .join("");
}
