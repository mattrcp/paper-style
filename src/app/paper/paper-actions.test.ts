import { describe, expect, it } from "vitest";

import { handlePaperAction } from "./paper-actions";
import { PAPER_ACTIONS } from "./paper-schema-sections";
import { PAPER_CANVAS, PAPER_PRESETS, PAPER_TARGETS, type PaperPresetName } from "./paper-values";

type Applied = { history?: string; historyGroup?: string; label?: string; type: string; values: Record<string, unknown> };

function context(value: string, state: unknown = baseState()) {
  const dispatched: Applied[] = [];
  const feedback: { code: string; message: string }[] = [];
  const args = {
    action: { value },
    dispatch: (command: Applied) => dispatched.push(command),
    reportFeedback: (item: { code: string; message: string }) => feedback.push(item),
    reportProgress: () => undefined,
    resolveMediaResource: async () => null,
    state,
  };
  return { args, dispatched, feedback };
}

function baseState(values: Record<string, unknown> = {}) {
  return { canvas: { size: { height: PAPER_CANVAS.height, unit: "px", width: PAPER_CANVAS.width } }, values };
}

const run = (value: string, state?: unknown) => {
  const ctx = context(value, state);
  const result = (handlePaperAction as unknown as (a: unknown) => unknown)(ctx.args);
  return { ...ctx, result };
};

describe("handlePaperAction presets", () => {
  it.each(Object.keys(PAPER_PRESETS) as PaperPresetName[])("%s writes its whole look in one undo step", (name) => {
    const { dispatched } = run(PAPER_ACTIONS[name]);
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]!.type).toBe("controls.apply");
    expect(dispatched[0]!.values).toEqual(PAPER_PRESETS[name]);
    expect(typeof dispatched[0]!.label).toBe("string");
  });

  it("never writes the code or backdrop settings, so a preset keeps the user's export choices", () => {
    for (const name of Object.keys(PAPER_PRESETS) as PaperPresetName[]) {
      const written = Object.keys(run(PAPER_ACTIONS[name]).dispatched[0]!.values);
      for (const key of ["codeFormat", "codeAnimation", "background", "includeBackground"] as const) {
        expect(written).not.toContain(PAPER_TARGETS[key]);
      }
    }
  });

  it("ignores an unknown action", () => {
    const { dispatched, result } = run("paper.preset.nope");
    expect(dispatched).toEqual([]);
    expect(result).toBeUndefined();
  });

  it("does not handle the copy buttons: they are their own control and copy for themselves", () => {
    for (const value of ["paper.copyCode", "paper.copyPattern", "paper.copyEdge"]) {
      const { dispatched, result } = run(value);
      expect(dispatched, value).toEqual([]);
      expect(result, value).toBeUndefined();
    }
  });
});
