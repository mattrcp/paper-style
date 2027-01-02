// "Copy to Figma": the pattern, or the ripped edge, as standalone SVG markup for the clipboard.
// Figma reads SVG text on paste and turns every element into a vector layer named after its id. Both copies use the
// sheet's own frame and origin, so pasting the pattern and the edge one after the other lines them up.
import { fmt } from "./paper-geometry";
import type { Sheet } from "./paper-sheet";
import { buildPaperShapeNodes, buildPatternOnlyNodes, serializeSvg, type SvgNode } from "./paper-svg";
import type { PaperParams } from "./paper-values";

function standaloneSvg(nodes: readonly SvgNode[], sheet: Sheet): string {
  const width = fmt(sheet.width);
  const height = fmt(sheet.height);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${serializeSvg(nodes)}</svg>`;
}

/** The lines, grid, dots or fibers alone, cut to the ripped edge when there is one. No paper, no noise. */
export function buildPatternSvg(sheet: Sheet, params: PaperParams): string {
  return standaloneSvg(buildPatternOnlyNodes(sheet, params, 0, 0), sheet);
}

/** The paper shape alone: the outline in the paper color, with its lighter rim under it. No pattern, no noise. */
export function buildEdgeSvg(sheet: Sheet, params: PaperParams): string {
  return standaloneSvg(buildPaperShapeNodes(sheet, params, 0, 0), sheet);
}
