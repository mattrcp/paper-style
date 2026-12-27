import { afterEach, describe, expect, it, vi } from "vitest";

import { handlePaperAction } from "./paper-actions";
import { PAPER_ACTIONS } from "./paper-schema-sections";
import { PAPER_CANVAS, PAPER_DEFAULTS, PAPER_PRESETS, PAPER_TARGETS, type PaperPresetName } from "./paper-values";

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

afterEach(() => vi.unstubAllGlobals());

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
});

describe("handlePaperAction copyCode", () => {
  it("copies the sheet for the current state once", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const { result, feedback } = run(PAPER_ACTIONS.copyCode);
    await result;
    expect(writeText).toHaveBeenCalledTimes(1);
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain('id="line-01"');
    expect(text).toContain('id="line-19"');
    expect(text).not.toContain('id="line-20"');
    expect(text).toContain('viewBox="0 0 2000 1300"');
    expect(feedback).toEqual([]);
  });

  it("follows the stored controls: grid, React and no animation", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const state = baseState({
      [PAPER_TARGETS.codeAnimation]: "none",
      [PAPER_TARGETS.codeFormat]: "react",
      [PAPER_TARGETS.columns]: 4,
      [PAPER_TARGETS.squareSpacing]: false,
      [PAPER_TARGETS.rows]: 3,
      [PAPER_TARGETS.type]: "grid",
    });
    await run(PAPER_ACTIONS.copyCode, state).result;
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain("export function PaperSheet()");
    expect(text).toContain('id="col-04"');
    expect(text).toContain('id="row-03"');
    expect(text).not.toContain('id="col-05"');
    expect(text).not.toContain("@keyframes");
  });

  it("uses the canvas size, not the default, for the viewBox", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const state = { canvas: { size: { height: 600, unit: "px", width: 800 } }, values: {} };
    await run(PAPER_ACTIONS.copyCode, state).result;
    expect((writeText.mock.calls[0] as unknown as [string])[0]).toContain('viewBox="0 0 800 600"');
  });

  it("tells the user when the clipboard refuses", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => { throw new Error("denied"); }) } });
    const { result, feedback } = run(PAPER_ACTIONS.copyCode);
    await result;
    expect(feedback).toHaveLength(1);
    expect(feedback[0]!.code).toBe("code-copy-failed");
    expect(feedback[0]!.message.length).toBeGreaterThan(10);
  });

  it("tells the user when there is no clipboard at all", async () => {
    vi.stubGlobal("navigator", {});
    const { result, feedback } = run(PAPER_ACTIONS.copyCode);
    await result;
    expect(feedback.map((f) => f.code)).toEqual(["code-copy-failed"]);
  });

  it("keeps the default look when the stored values are missing", () => {
    expect(PAPER_DEFAULTS.lineCount).toBe(19);
  });
});
