import { afterEach, describe, expect, it, vi } from "vitest";

import { PAPER_COPY_KIND_BY_TARGET, writePaperCopy, type PaperCopyKind } from "./paper-clipboard";
import { PAPER_CANVAS, PAPER_TARGETS } from "./paper-values";

type CopyState = { canvas: { size: { height: number; unit: string; width: number } }; values: Record<string, unknown> };

const stateWith = (values: Record<string, unknown> = {}, size: { height: number; width: number } = { height: PAPER_CANVAS.height, width: PAPER_CANVAS.width }): CopyState => ({ canvas: { size: { ...size, unit: "px" } }, values });
const ripped = { [PAPER_TARGETS.torn]: true };
const STANDALONE = '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1300" viewBox="0 0 2000 1300">';

function stubClipboard() {
  const writeText = vi.fn(async (_text: string) => undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  return writeText;
}
const written = (writeText: ReturnType<typeof stubClipboard>) => (writeText.mock.calls[0] as unknown as [string])[0];

afterEach(() => vi.unstubAllGlobals());

describe("PAPER_COPY_KIND_BY_TARGET", () => {
  it("maps the three copy buttons' targets to what they copy", () => {
    expect(PAPER_COPY_KIND_BY_TARGET).toEqual({
      [PAPER_TARGETS.copyCode]: "code",
      [PAPER_TARGETS.copyEdge]: "edge",
      [PAPER_TARGETS.copyPattern]: "pattern",
    });
  });
});

describe.each(["code", "edge", "pattern"] as const satisfies readonly PaperCopyKind[])("writePaperCopy %s", (kind) => {
  it("writes the text once, as plain text, and resolves", async () => {
    const writeText = stubClipboard();
    await expect(writePaperCopy(kind, stateWith(ripped))).resolves.toBeUndefined();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(written(writeText).length).toBeGreaterThan(100);
  });

  it("uses the canvas size, not the default", async () => {
    const writeText = stubClipboard();
    await writePaperCopy(kind, stateWith(ripped, { height: 600, width: 800 }));
    expect(written(writeText)).toContain('viewBox="0 0 800 600"');
  });

  it("falls back to the default size when the canvas reports none", async () => {
    const writeText = stubClipboard();
    await writePaperCopy(kind, stateWith(ripped, { height: 0, width: 0 }));
    expect(written(writeText)).toContain('viewBox="0 0 2000 1300"');
  });

  it("rejects when the clipboard refuses, so the button can say so", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => { throw new Error("denied"); }) } });
    await expect(writePaperCopy(kind, stateWith(ripped))).rejects.toThrow();
  });

  it("rejects when there is no clipboard at all", async () => {
    vi.stubGlobal("navigator", {});
    await expect(writePaperCopy(kind, stateWith(ripped))).rejects.toThrow();
  });
});

describe("what each kind writes", () => {
  it("pattern is a standalone SVG of the stored look's lines, with nothing of the paper", async () => {
    const writeText = stubClipboard();
    await writePaperCopy("pattern", stateWith({ [PAPER_TARGETS.columns]: 4, [PAPER_TARGETS.rows]: 3, [PAPER_TARGETS.squareSpacing]: false, [PAPER_TARGETS.type]: "grid" }));
    const text = written(writeText);
    expect(text.startsWith(STANDALONE)).toBe(true);
    expect(text).toContain('id="col-04"');
    expect(text).toContain('id="row-03"');
    expect(text).not.toMatch(/paper-sheet|paper-rim|paper-grain|<filter/);
  });

  it("edge is a standalone SVG of the stored paper shape, with nothing of the pattern", async () => {
    const writeText = stubClipboard();
    await writePaperCopy("edge", stateWith({ [PAPER_TARGETS.paperColor]: "#C9A472", [PAPER_TARGETS.torn]: true }));
    const text = written(writeText);
    expect(text.startsWith(STANDALONE)).toBe(true);
    expect(text).toContain('fill="#C9A472" id="paper-sheet"');
    expect(text).toContain('id="paper-rim"');
    expect(text).not.toMatch(/<line |line-01/);
  });

  it("code is the HTML or React snippet for the stored format and animation", async () => {
    const writeText = stubClipboard();
    await writePaperCopy("code", stateWith({ [PAPER_TARGETS.codeAnimation]: "none", [PAPER_TARGETS.codeFormat]: "react" }));
    const text = written(writeText);
    expect(text).toContain("export function PaperSheet()");
    expect(text).toContain('id="line-19"');
    expect(text).not.toContain("@keyframes");
  });

  it("code for the default look holds one element per line", async () => {
    const writeText = stubClipboard();
    await writePaperCopy("code", stateWith());
    const text = written(writeText);
    expect(text).toContain('id="line-01"');
    expect(text).toContain('id="line-19"');
    expect(text).not.toContain('id="line-20"');
    expect(text).toContain('viewBox="0 0 2000 1300"');
  });
});
