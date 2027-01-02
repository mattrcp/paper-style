// The control panel: one section per job. Count sliders can be typed past their visible end, up to the hard limits.
import { defineToolcraftCustomControlType, type ToolcraftControlSchema } from "@/toolcraft/runtime";

import { PAPER_DEFAULTS as D, PAPER_LIMITS as L, PAPER_TARGETS as T } from "./paper-values";

export const PAPER_ACTIONS = {
  blueNotebook: "paper.preset.blueNotebook",
  blueprint: "paper.preset.blueprint",
  dotCanvas: "paper.preset.dotCanvas",
  graph: "paper.preset.graph",
  handmade: "paper.preset.handmade",
  kraftFiber: "paper.preset.kraftFiber",
  rippedNotebook: "paper.preset.rippedNotebook",
  ruled: "paper.preset.ruled",
} as const;

/** The Copy buttons. Toolcraft's built-in Actions button cannot show "Copied", so they use a small control of our own. */
export const PAPER_COPY_CONTROL = defineToolcraftCustomControlType("paperCopy");

type Section = Readonly<{
  controls: Readonly<Record<string, ToolcraftControlSchema>>;
  description?: string;
  id: string;
  title: string;
}>;

type Predicate = Readonly<Record<string, unknown>>;

const always = { mode: "always" } as const;

type SliderOptions = Readonly<{
  description?: string;
  /** Counts only: the hard limit a typed value may reach past the slider's visible end. */
  hardLimit?: readonly [number, number];
  unit?: string;
}>;

const slider = (
  target: string,
  label: string,
  defaultValue: number,
  min: number,
  max: number,
  step: number,
  { description, hardLimit, unit }: SliderOptions = {},
): ToolcraftControlSchema => ({
  applicability: always,
  defaultValue,
  ...(description ? { description } : {}),
  ...(hardLimit ? { editableRange: { hardMax: hardLimit[1], hardMin: hardLimit[0] } } : {}),
  label,
  max,
  min,
  sliderValueKind: hardLimit ? "discrete" : "continuous",
  step,
  target,
  type: "slider",
  ...(unit ? { unit } : {}),
});

const toggle = (target: string, label: string, defaultValue: boolean, description?: string): ToolcraftControlSchema => ({
  applicability: always,
  defaultValue,
  ...(description ? { description } : {}),
  label,
  target,
  type: "switch",
});

const color = (target: string, label: string, defaultValue: string, description?: string): ToolcraftControlSchema => ({
  applicability: always,
  defaultValue,
  ...(description ? { description } : {}),
  label,
  target,
  type: "color",
});

const segmented = (
  target: string,
  label: string,
  defaultValue: string,
  options: readonly (readonly [string, string])[],
  description?: string,
): ToolcraftControlSchema => ({
  applicability: always,
  defaultValue,
  ...(description ? { description } : {}),
  label,
  options: options.map(([optionLabel, value]) => ({ label: optionLabel, value })),
  target,
  type: "segmented",
});

const when = (control: ToolcraftControlSchema, ...all: readonly Predicate[]): ToolcraftControlSchema =>
  ({ ...control, applicability: { all, mode: "conditional" } }) as ToolcraftControlSchema;

const isType = (type: string): Predicate => ({ equals: type, target: T.type });
const isLines = isType("lines");
const isGrid = isType("grid");
const isDots = isType("dots");
const isFibers = isType("fibers");
const sizedByRows: Predicate = { equals: false, target: T.squareSpacing };
const stroked: Predicate = { oneOf: ["lines", "grid", "fibers"], target: T.type };
const hasPaper: Predicate = { equals: true, target: T.paperFill };
const hasNoise: Predicate = { equals: true, target: T.grainOn };
const hasGrain: Predicate = { greaterThan: 0, target: T.grain };
const isTorn: Predicate = { equals: true, target: T.torn };
const copyButton = (target: string, description: string): ToolcraftControlSchema => ({
  applicability: always,
  defaultValue: null,
  description,
  label: false,
  target,
  type: PAPER_COPY_CONTROL,
});

const hasPadding: Predicate = { equals: true, target: T.padOn };

const sheetSize = "Keeps lines, dots and fibers this far in from the sheet edge. Off keeps your four values for when you turn it back on. The ripped edge is cut by the sheet, not by the padding.";

export const paperControlSections = [
  {
    controls: {
      type: segmented(
        T.type,
        "Type",
        D.type,
        [["Lines", "lines"], ["Grid", "grid"], ["Dots", "dots"], ["Fibers", "fibers"]],
        "One sheet has one pattern. Lines are ruled paper, Grid is graph paper, Dots are a canvas grid, Fibers are paper fibers.",
      ),
    },
    id: "style",
    title: "Style",
  },
  {
    controls: {
      presets: {
        actions: [
          { label: "Blue Notebook", value: PAPER_ACTIONS.blueNotebook },
          { label: "Ruled", value: PAPER_ACTIONS.ruled },
          { label: "Ripped Notebook", value: PAPER_ACTIONS.rippedNotebook },
          { label: "Graph", value: PAPER_ACTIONS.graph },
          { label: "Blueprint", value: PAPER_ACTIONS.blueprint },
          { label: "Dot Canvas", value: PAPER_ACTIONS.dotCanvas },
          { label: "Kraft Fiber", value: PAPER_ACTIONS.kraftFiber },
          { label: "Handmade", value: PAPER_ACTIONS.handmade },
        ],
        applicability: always,
        defaultValue: null,
        description: "Starting looks. Each one replaces the pattern, color, edge and noise settings. Your code and background settings stay.",
        label: "Looks",
        target: T.presets,
        type: "actions",
      },
    },
    id: "presets",
    title: "Presets",
  },
  {
    controls: {
      lineCount: when(slider(T.lineCount, "Lines", D.lineCount, L.lineCount[0], 60, 1, { description: "How many lines. Type a number to go past the slider.", hardLimit: L.lineCount }), isLines),
      columns: when(slider(T.columns, "Columns", D.columns, L.columns[0], 60, 1, { description: "Vertical grid lines.", hardLimit: L.columns }), isGrid),
      rows: when(slider(T.rows, "Rows", D.rows, L.rows[0], 60, 1, { description: "Horizontal grid lines.", hardLimit: L.rows }), isGrid, sizedByRows),
      dotColumns: when(slider(T.dotColumns, "Columns", D.dotColumns, L.dotColumns[0], 80, 1, { description: "Dots across the sheet.", hardLimit: L.dotColumns }), isDots),
      dotRows: when(slider(T.dotRows, "Rows", D.dotRows, L.dotRows[0], 60, 1, { description: "Dots down the sheet.", hardLimit: L.dotRows }), isDots, sizedByRows),
      squareSpacing: when(
        toggle(T.squareSpacing, "Square spacing", D.squareSpacing, "Rows follow Columns so the gap is the same across and down."),
        { oneOf: ["grid", "dots"], target: T.type },
      ),
      dotSize: when(slider(T.dotSize, "Dot size", D.dotSize, L.dotSize[0], 20, 0.5, { description: "Dot diameter in pixels.", unit: "px" }), isDots),
      fiberCount: when(slider(T.fiberCount, "Fibers", D.fiberCount, L.fiberCount[0], 1500, 1, { description: "How many fibers. Type a number to go past the slider.", hardLimit: L.fiberCount }), isFibers),
      fiberLength: when(slider(T.fiberLength, "Length", D.fiberLength, L.fiberLength[0], 300, 1, { unit: "px" }), isFibers),
      fiberCurl: when(slider(T.fiberCurl, "Curl", D.fiberCurl, L.fiberCurl[0], L.fiberCurl[1], 0.01, { description: "0 is straight; 1 bends each fiber the most." }), isFibers),
      fiberSpread: when(slider(T.fiberSpread, "Spread", D.fiberSpread, L.fiberSpread[0], L.fiberSpread[1], 1, { description: "How far each fiber may turn from the sheet's angle, either way.", unit: "°" }), isFibers),
      fiberSeed: when(slider(T.fiberSeed, "Fiber seed", D.fiberSeed, L.fiberSeed[0], L.fiberSeed[1], 1, { description: "A different seed lays the fibers differently." }), isFibers),
      lineWeight: when(slider(T.lineWeight, "Line weight", D.lineWeight, L.lineWeight[0], 12, 0.25, { unit: "px" }), stroked),
      copyPattern: copyButton(
        T.copyPattern,
        "Copies only the lines, grid, dots or fibers as SVG, with no paper and no noise. Paste it on a Figma canvas with Cmd+V: every line becomes a vector layer named after its id.",
      ),
    },
    id: "pattern",
    title: "Pattern",
  },
  {
    controls: {
      rotation: slider(T.rotation, "Rotation", D.rotation, L.rotation[0], L.rotation[1], 1, { description: "0 draws horizontal lines, 90 draws vertical ones. The sheet itself does not turn.", unit: "°" }),
      padOn: toggle(T.padOn, "Padding", D.padOn, sheetSize),
      padTop: when(slider(T.padTop, "Padding top", D.padTop, L.padding[0], 600, 1, { unit: "px" }), hasPadding),
      padRight: when(slider(T.padRight, "Padding right", D.padRight, L.padding[0], 600, 1, { unit: "px" }), hasPadding),
      padBottom: when(slider(T.padBottom, "Padding bottom", D.padBottom, L.padding[0], 600, 1, { unit: "px" }), hasPadding),
      padLeft: when(slider(T.padLeft, "Padding left", D.padLeft, L.padding[0], 600, 1, { unit: "px" }), hasPadding),
    },
    id: "sheet",
    title: "Sheet",
  },
  {
    controls: {
      paperFill: toggle(T.paperFill, "Paper fill", D.paperFill, "Turn off to export only the lines, dots or fibers, with no paper under them."),
      paperColor: when(color(T.paperColor, "Paper color", D.paperColor), hasPaper),
      lineColor: color(T.lineColor, "Line color", D.lineColor, "The color of the lines, grid, dots or fibers."),
      lineOpacity: slider(T.lineOpacity, "Line opacity", D.lineOpacity, L.lineOpacity[0], L.lineOpacity[1], 0.01),
    },
    id: "color",
    title: "Color",
  },
  {
    controls: {
      torn: toggle(T.torn, "Ripped edge", D.torn, "Rips the sheet's border like ripped paper. Lines and dots are cut by the rip."),
      tornTop: when(toggle(T.tornTop, "Rip top", D.tornTop), isTorn),
      tornRight: when(toggle(T.tornRight, "Rip right", D.tornRight), isTorn),
      tornBottom: when(toggle(T.tornBottom, "Rip bottom", D.tornBottom), isTorn),
      tornLeft: when(toggle(T.tornLeft, "Rip left", D.tornLeft), isTorn),
      roughness: when(slider(T.roughness, "Depth", D.roughness, L.roughness[0], 200, 1, { description: "How far the rip bites into the sheet, in pixels. Capped at 22% of the shorter side.", unit: "px" }), isTorn),
      detail: when(slider(T.detail, "Jaggedness", D.detail, L.detail[0], L.detail[1], 1, { description: "Low is a few big rips, high is many small ones." }), isTorn),
      rimWidth: when(slider(T.rimWidth, "Rim", D.rimWidth, L.rimWidth[0], 40, 1, { description: "The lighter fringe along a ripped edge. 0 turns it off.", unit: "px" }), isTorn),
      edgeSeed: when(slider(T.edgeSeed, "Rip seed", D.edgeSeed, L.edgeSeed[0], L.edgeSeed[1], 1, { description: "A different seed rips the sheet differently." }), isTorn),
      copyEdge: when(
        copyButton(
          T.copyEdge,
          "Copies only the ripped paper shape as SVG: the outline in the paper color with the lighter rim under it. Paste it into Figma with Cmd+V. It lines up with Copy pattern.",
        ),
        isTorn,
      ),
    },
    id: "edge",
    title: "Edge",
  },
  {
    controls: {
      grainOn: when(toggle(T.grainOn, "Noise", D.grainOn, "Fine paper noise over the sheet. Off keeps your amount for when you turn it back on."), hasPaper),
      grain: when(slider(T.grain, "Amount", D.grain, L.grain[0], L.grain[1], 1, { description: "How strong the noise is. 0 is smooth." }), hasPaper, hasNoise),
      grainSeed: when(slider(T.grainSeed, "Seed", D.grainSeed, L.grainSeed[0], L.grainSeed[1], 1, { description: "A different seed scatters the noise differently." }), hasPaper, hasNoise, hasGrain),
      grainInSvg: when(
        toggle(T.grainInSvg, "Noise in SVG", D.grainInSvg, "Adds the noise to the SVG as one small filter. Turn off for the smallest, cleanest file."),
        hasPaper,
        hasNoise,
        hasGrain,
      ),
    },
    id: "grain",
    title: "Noise",
  },
  {
    controls: {
      codeFormat: segmented(T.codeFormat, "Format", D.codeFormat, [["HTML", "html"], ["React", "react"]], "What Copy code puts on the clipboard."),
      codeAnimation: segmented(
        T.codeAnimation,
        "Animation",
        D.codeAnimation,
        [["None", "none"], ["Fade in", "fade"], ["Draw in", "draw"]],
        "A starter animation in the copied code. Every line, dot or fiber is its own element, so you can restyle it. The downloaded SVG has none.",
      ),
      copyCode: copyButton(T.copyCode, "Copies the sheet as an inline SVG with ids, classes and a staggered animation you can edit."),
    },
    id: "code",
    title: "Code",
  },
  {
    controls: {
      includeBackground: {
        applicability: always,
        defaultValue: false,
        description: "Fills the space behind the sheet. Off keeps PNG and SVG transparent outside a ripped edge. JPG always has a background.",
        label: "Background",
        target: T.includeBackground,
        type: "switch",
      },
      background: {
        applicability: always,
        defaultValue: "#FFFFFF",
        label: "Background color",
        target: T.background,
        type: "color",
      },
    },
    id: "background",
    title: "Background",
  },
] as const satisfies readonly Section[];
