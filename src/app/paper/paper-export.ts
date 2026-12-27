// PNG/JPG and SVG export. Both build the same sheet as the live canvas, shifted into the export frame.
import type { ToolcraftProductExportRenderer, ToolcraftProductSvgExportRenderer } from "@/toolcraft/runtime";

import { buildSheet, paintSheet } from "./paper-sheet";
import { buildSvgNodes, type SvgNode } from "./paper-svg";
import { readPaperParams } from "./paper-values";

const BASE_NAME = "paper-style";
const SVG_NS = "http://www.w3.org/2000/svg";

/** PNG/JPG: the live painter, with the sheet's top-left at the frame's top-left. */
export const paperRasterFrameRenderer: ToolcraftProductExportRenderer = {
  baseFileName: BASE_NAME,
  renderFrame: ({ context, frame, state }) => {
    const params = readPaperParams(state.values);
    paintSheet(context, buildSheet(params, frame.width, frame.height), params, frame.x, frame.y);
  },
};

/** Turns the plain node tree into real SVG elements. The only place this app touches the DOM for export. */
function appendNodes(document: Document, parent: Element, nodes: readonly SvgNode[]): void {
  for (const node of nodes) {
    const element = document.createElementNS(SVG_NS, node.name);
    for (const [name, value] of Object.entries(node.attrs)) element.setAttribute(name, value);
    if (node.children) appendNodes(document, element, node.children);
    parent.append(element);
  }
}

/** SVG: every line, dot or fiber is its own element with an id, so the file can be animated. */
export const paperVectorFrameRenderer: ToolcraftProductSvgExportRenderer = {
  baseFileName: BASE_NAME,
  renderFrame: ({ container, frame, state }) => {
    const params = readPaperParams(state.values);
    const sheet = buildSheet(params, frame.width, frame.height);
    appendNodes(container.ownerDocument, container, buildSvgNodes(sheet, params, frame.x, frame.y));
  },
};
