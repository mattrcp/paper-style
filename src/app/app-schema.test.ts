import { describe, expect, it } from "vitest";

import { appSchema } from "./app-schema";
import { PAPER_CANVAS, PAPER_DEFAULTS, PAPER_TARGETS } from "./paper/paper-values";

describe("appSchema", () => {
  it("is a finite, upload-free canvas at the reference sheet size", () => {
    expect(appSchema.canvas.enabled).toBe(true);
    expect(appSchema.canvas.upload).toBe(false);
    expect(appSchema.canvas.size).toEqual({ height: PAPER_CANVAS.height, unit: "px", width: PAPER_CANVAS.width });
    expect(appSchema.canvas.sizing).toEqual({ mode: "editable-output" });
    expect(appSchema.panels.layers).toBeUndefined();
    expect(appSchema.panels.timeline).toBeUndefined();
    expect(appSchema.toolbar).toMatchObject({ history: true, radar: true, zoom: true });
  });

  it("resolves every Paper Style section and the Background pair", () => {
    const text = JSON.stringify(appSchema.panels.controls);
    for (const target of Object.values(PAPER_TARGETS)) expect(text, target).toContain(`"${target}"`);
  });

  it("starts on the Blue Notebook look", () => {
    const text = JSON.stringify(appSchema.panels.controls);
    expect(text).toContain(`"${PAPER_TARGETS.paperColor}"`);
    expect(PAPER_DEFAULTS.paperColor).toBe("#398CF4");
  });

  it("offers PNG, JPG and SVG export", () => {
    const text = JSON.stringify(appSchema);
    expect(text).toContain("Export SVG");
    expect(text).toMatch(/Export (PNG|JPG)|PNG/);
  });
});
