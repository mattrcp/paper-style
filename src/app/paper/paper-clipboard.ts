// What each Copy button puts on the clipboard: the code snippet, the ripped edge or the pattern, for the sheet at the
// current canvas size. It throws when the browser refuses, so the button can say so.
import { buildCodeSnippet } from "./paper-code";
import { buildEdgeSvg, buildPatternSvg } from "./paper-copy";
import { buildSheet } from "./paper-sheet";
import { PAPER_CANVAS, PAPER_TARGETS, readPaperParams } from "./paper-values";

export type PaperCopyKind = "code" | "edge" | "pattern";

/** Which Copy button a control target is. */
export const PAPER_COPY_KIND_BY_TARGET: Readonly<Record<string, PaperCopyKind>> = {
  [PAPER_TARGETS.copyCode]: "code",
  [PAPER_TARGETS.copyEdge]: "edge",
  [PAPER_TARGETS.copyPattern]: "pattern",
};

type CopyState = Readonly<{
  canvas: Readonly<{ size: Readonly<{ height: number; width: number }> }>;
  values: Readonly<Record<string, unknown>>;
}>;

const BUILDERS = { code: buildCodeSnippet, edge: buildEdgeSvg, pattern: buildPatternSvg } as const;

export async function writePaperCopy(kind: PaperCopyKind, state: CopyState): Promise<void> {
  const { height, width } = state.canvas.size;
  const params = readPaperParams(state.values);
  const sheet = buildSheet(params, width > 0 ? width : PAPER_CANVAS.width, height > 0 ? height : PAPER_CANVAS.height);
  await navigator.clipboard.writeText(BUILDERS[kind](sheet, params));
}
