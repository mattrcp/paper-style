// Panel actions: the eight looks. The Copy buttons are their own control (paper-copy-control.tsx).
import type { ToolcraftPanelActionHandler } from "@/toolcraft/runtime/react";

import { PAPER_ACTIONS } from "./paper-schema-sections";
import { PAPER_PRESETS, type PaperPresetName } from "./paper-values";

const PRESET_BY_ACTION: Readonly<Record<string, PaperPresetName>> = Object.fromEntries(
  (Object.keys(PAPER_PRESETS) as PaperPresetName[]).map((name) => [PAPER_ACTIONS[name], name]),
);

/** A look writes every look setting in one undo step and leaves the code and backdrop settings alone. */
export const handlePaperAction: ToolcraftPanelActionHandler = (context) => {
  const name = PRESET_BY_ACTION[context.action.value];
  if (!name) return undefined;
  context.dispatch({ label: "Paper look", type: "controls.apply", values: { ...PAPER_PRESETS[name] } });
  return undefined;
};
