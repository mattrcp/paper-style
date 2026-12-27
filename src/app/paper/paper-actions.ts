// Panel actions: the eight looks, and Copy code.
import type { ToolcraftPanelActionHandler } from "@/toolcraft/runtime/react";

import { buildCodeSnippet } from "./paper-code";
import { PAPER_ACTIONS } from "./paper-schema-sections";
import { buildSheet } from "./paper-sheet";
import { PAPER_CANVAS, PAPER_PRESETS, readPaperParams, type PaperPresetName } from "./paper-values";

const PRESET_BY_ACTION: Readonly<Record<string, PaperPresetName>> = Object.fromEntries(
  (Object.keys(PAPER_PRESETS) as PaperPresetName[]).map((name) => [PAPER_ACTIONS[name], name]),
);

const COPY_FAILED = "Copy code could not reach the clipboard. Allow clipboard access for this page and try again.";

async function copyCode(
  context: Parameters<ToolcraftPanelActionHandler>[0],
): Promise<void> {
  const { reportFeedback, state } = context;
  try {
    const size = state.canvas.size;
    const width = size.width > 0 ? size.width : PAPER_CANVAS.width;
    const height = size.height > 0 ? size.height : PAPER_CANVAS.height;
    const params = readPaperParams(state.values);
    await navigator.clipboard.writeText(buildCodeSnippet(buildSheet(params, width, height), params));
  } catch {
    reportFeedback({ code: "code-copy-failed", message: COPY_FAILED });
  }
}

/** A look writes every look setting in one undo step and leaves the code and backdrop settings alone. */
export const handlePaperAction: ToolcraftPanelActionHandler = (context) => {
  const value = context.action.value;
  if (value === PAPER_ACTIONS.copyCode) return copyCode(context);
  const name = PRESET_BY_ACTION[value];
  if (!name) return undefined;
  context.dispatch({ label: "Paper look", type: "controls.apply", values: { ...PAPER_PRESETS[name] } });
  return undefined;
};
