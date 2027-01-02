import { describe, expect, it } from "vitest";

import { PAPER_ACTIONS, PAPER_COPY_CONTROL, paperControlSections } from "./paper-schema-sections";
import { PAPER_DEFAULTS, PAPER_LIMITS, PAPER_PRESETS, PAPER_TARGETS, type PaperParams } from "./paper-values";

type Control = Readonly<Record<string, unknown>> & { target: string; type: string };

const controls: readonly Control[] = paperControlSections.flatMap((section) => Object.values(section.controls) as Control[]);
const byTarget = (target: string): Control => {
  const found = controls.find((c) => c.target === target);
  if (!found) throw new Error(`no control for ${target}`);
  return found;
};

describe("paperControlSections", () => {
  it("orders the sections Style, Presets, Pattern, Sheet, Color, Edge, Grain, Code, Background", () => {
    expect(paperControlSections.map((s) => s.id)).toEqual(["style", "presets", "pattern", "sheet", "color", "edge", "grain", "code", "background"]);
  });

  it("gives every state key exactly one control and no control a stray key", () => {
    const targets = controls.map((c) => c.target);
    expect(new Set(targets).size).toBe(targets.length);
    expect([...targets].sort()).toEqual(Object.values(PAPER_TARGETS).sort());
  });

  it("starts every control at the Blue Notebook default", () => {
    const missing: string[] = [];
    for (const key of Object.keys(PAPER_TARGETS) as (keyof typeof PAPER_TARGETS)[]) {
      const control = byTarget(PAPER_TARGETS[key]);
      if (key === "background" || key === "copyCode" || key === "copyEdge" || key === "copyPattern" || key === "includeBackground" || key === "presets") continue;
      if (control.defaultValue !== PAPER_DEFAULTS[key]) missing.push(`${key}: ${String(control.defaultValue)} != ${String(PAPER_DEFAULTS[key])}`);
    }
    expect(missing).toEqual([]);
  });

  it("declares the backdrop pair with the exact runtime labels, off by default", () => {
    expect(byTarget(PAPER_TARGETS.includeBackground)).toMatchObject({ defaultValue: false, label: "Background", type: "switch" });
    expect(byTarget(PAPER_TARGETS.background)).toMatchObject({ defaultValue: "#FFFFFF", label: "Background color", type: "color" });
  });

  it("offers Lines, Grid, Dots and Fibers in that order as a segmented control", () => {
    const type = byTarget(PAPER_TARGETS.type) as Control & { options: { label: string; value: string }[] };
    expect(type.type).toBe("segmented");
    expect(type.options.map((o) => o.label)).toEqual(["Lines", "Grid", "Dots", "Fibers"]);
    expect(type.options.map((o) => o.value)).toEqual(["lines", "grid", "dots", "fibers"]);
  });

  it.each([
    ["lineCount", PAPER_LIMITS.lineCount],
    ["columns", PAPER_LIMITS.columns],
    ["rows", PAPER_LIMITS.rows],
    ["dotColumns", PAPER_LIMITS.dotColumns],
    ["dotRows", PAPER_LIMITS.dotRows],
    ["fiberCount", PAPER_LIMITS.fiberCount],
  ] as const)("lets %s be typed past the slider's end, up to its hard limit", (key, limit) => {
    const control = byTarget(PAPER_TARGETS[key]) as Control & { editableRange: { hardMax: number; hardMin: number }; max: number; min: number; sliderValueKind: string; step: number };
    expect(control.type).toBe("slider");
    expect(control.editableRange).toEqual({ hardMax: limit[1], hardMin: limit[0] });
    expect(control.sliderValueKind).toBe("discrete");
    expect(control.step).toBe(1);
    expect(control.min).toBe(limit[0]);
    expect(control.max).toBeLessThanOrEqual(limit[1]);
    expect(PAPER_DEFAULTS[key]).toBeLessThanOrEqual(control.max);
  });

  it("keeps every slider's visible scale inside its hard limit and around its default", () => {
    for (const key of Object.keys(PAPER_TARGETS) as (keyof PaperParams)[]) {
      const control = byTarget(PAPER_TARGETS[key]) as Control & { max?: number; min?: number };
      if (control.type !== "slider") continue;
      const limit = key.startsWith("pad") ? PAPER_LIMITS.padding : (PAPER_LIMITS as Record<string, readonly [number, number]>)[key];
      expect(limit, key).toBeDefined();
      expect(control.min, key).toBeGreaterThanOrEqual(limit[0]);
      expect(control.max, key).toBeLessThanOrEqual(limit[1]);
      expect(PAPER_DEFAULTS[key] as number, key).toBeGreaterThanOrEqual(control.min as number);
      expect(PAPER_DEFAULTS[key] as number, key).toBeLessThanOrEqual(control.max as number);
    }
  });

  it("gives each padding side its own px slider", () => {
    for (const side of ["padTop", "padRight", "padBottom", "padLeft"] as const) {
      expect(byTarget(PAPER_TARGETS[side])).toMatchObject({ type: "slider", unit: "px" });
    }
  });

  it("shows each pattern's controls only for its own type", () => {
    const appliesTo = (key: keyof PaperParams): unknown => byTarget(PAPER_TARGETS[key]).applicability;
    expect(appliesTo("lineCount")).toEqual({ all: [{ equals: "lines", target: PAPER_TARGETS.type }], mode: "conditional" });
    expect(appliesTo("columns")).toEqual({ all: [{ equals: "grid", target: PAPER_TARGETS.type }], mode: "conditional" });
    expect(appliesTo("dotColumns")).toEqual({ all: [{ equals: "dots", target: PAPER_TARGETS.type }], mode: "conditional" });
    expect(appliesTo("fiberCount")).toEqual({ all: [{ equals: "fibers", target: PAPER_TARGETS.type }], mode: "conditional" });
    expect(appliesTo("squareSpacing")).toEqual({ all: [{ oneOf: ["grid", "dots"], target: PAPER_TARGETS.type }], mode: "conditional" });
  });

  it("hides the Rows controls while Square spacing is on, and the tear controls while Torn edge is off", () => {
    expect(byTarget(PAPER_TARGETS.rows).applicability).toEqual({
      all: [{ equals: "grid", target: PAPER_TARGETS.type }, { equals: false, target: PAPER_TARGETS.squareSpacing }],
      mode: "conditional",
    });
    expect(byTarget(PAPER_TARGETS.dotRows).applicability).toEqual({
      all: [{ equals: "dots", target: PAPER_TARGETS.type }, { equals: false, target: PAPER_TARGETS.squareSpacing }],
      mode: "conditional",
    });
    for (const key of ["tornTop", "tornRight", "tornBottom", "tornLeft", "roughness", "detail", "rimWidth", "edgeSeed"] as const) {
      expect(byTarget(PAPER_TARGETS[key]).applicability, key).toEqual({ all: [{ equals: true, target: PAPER_TARGETS.torn }], mode: "conditional" });
    }
  });

  it("calls the paper noise Noise and the torn border a Ripped edge, with Noise as an on/off switch", () => {
    const section = (id: string) => paperControlSections.find((s) => s.id === id)!;
    expect(section("grain").title).toBe("Noise");
    expect(section("edge").title).toBe("Edge");
    expect(byTarget(PAPER_TARGETS.grainOn)).toMatchObject({ defaultValue: true, label: "Noise", type: "switch" });
    expect(byTarget(PAPER_TARGETS.grain)).toMatchObject({ label: "Amount", type: "slider" });
    expect(byTarget(PAPER_TARGETS.grainSeed)).toMatchObject({ label: "Seed", type: "slider" });
    expect(byTarget(PAPER_TARGETS.grainInSvg)).toMatchObject({ label: "Noise in SVG", type: "switch" });
    expect(byTarget(PAPER_TARGETS.torn)).toMatchObject({ label: "Ripped edge", type: "switch" });
    expect(["tornTop", "tornRight", "tornBottom", "tornLeft"].map((k) => (byTarget(PAPER_TARGETS[k as "tornTop"]) as Control & { label: string }).label)).toEqual(["Rip top", "Rip right", "Rip bottom", "Rip left"]);
    expect((byTarget(PAPER_TARGETS.edgeSeed) as Control & { label: string }).label).toBe("Rip seed");
    const labels = controls.map((c) => String(c.label));
    expect(labels.filter((l) => /grain|torn|tear/i.test(l))).toEqual([]);
  });

  it("shows the Noise switch with a paper, the Amount while it is on, and the seed and SVG switch once there is some noise", () => {
    const paper = { equals: true, target: PAPER_TARGETS.paperFill };
    const on = { equals: true, target: PAPER_TARGETS.grainOn };
    expect(byTarget(PAPER_TARGETS.grainOn).applicability).toEqual({ all: [paper], mode: "conditional" });
    expect(byTarget(PAPER_TARGETS.grain).applicability).toEqual({ all: [paper, on], mode: "conditional" });
    for (const key of ["grainSeed", "grainInSvg"] as const) {
      expect(byTarget(PAPER_TARGETS[key]).applicability, key).toEqual({ all: [paper, on, { greaterThan: 0, target: PAPER_TARGETS.grain }], mode: "conditional" });
    }
  });

  it("puts a Padding switch after Rotation and shows the four sliders only while it is on", () => {
    const sheet = paperControlSections.find((s) => s.id === "sheet")!;
    expect(Object.keys(sheet.controls)).toEqual(["rotation", "padOn", "padTop", "padRight", "padBottom", "padLeft"]);
    expect(byTarget(PAPER_TARGETS.padOn)).toMatchObject({ defaultValue: true, label: "Padding", type: "switch" });
    for (const key of ["padTop", "padRight", "padBottom", "padLeft"] as const) {
      expect(byTarget(PAPER_TARGETS[key]).applicability, key).toEqual({ all: [{ equals: true, target: PAPER_TARGETS.padOn }], mode: "conditional" });
    }
  });

  it("puts Copy pattern at the end of Pattern and Copy ripped edge at the end of Edge, shown only while the edge is ripped", () => {
    const section = (id: string) => paperControlSections.find((s) => s.id === id)!;
    expect((paperControlSections.map((s) => s.id) as string[]).includes("figma")).toBe(false);
    expect(Object.keys(section("pattern").controls).at(-1)).toBe("copyPattern");
    expect(Object.keys(section("edge").controls).at(-1)).toBe("copyEdge");
    const pattern = byTarget(PAPER_TARGETS.copyPattern);
    const edge = byTarget(PAPER_TARGETS.copyEdge);
    expect(pattern).toMatchObject({ defaultValue: null, label: false, type: PAPER_COPY_CONTROL });
    expect(edge).toMatchObject({ defaultValue: null, label: false, type: PAPER_COPY_CONTROL });
    expect(pattern.applicability).toEqual({ mode: "always" });
    expect(edge.applicability).toEqual({ all: [{ equals: true, target: PAPER_TARGETS.torn }], mode: "conditional" });
    expect(String(pattern.description)).toMatch(/Figma/);
    expect(String(edge.description)).toMatch(/Figma/);
  });

  it("declares the eight presets as actions", () => {
    const presets = byTarget(PAPER_TARGETS.presets) as Control & { actions: { label: string; value: string }[] };
    expect(presets.type).toBe("actions");
    expect(presets.actions.map((a) => a.label)).toEqual(["Blue Notebook", "Ruled", "Ripped Notebook", "Graph", "Blueprint", "Dot Canvas", "Kraft Fiber", "Handmade"]);
    expect(presets.actions.map((a) => a.value)).toEqual(Object.keys(PAPER_PRESETS).length === 8 ? [
      PAPER_ACTIONS.blueNotebook, PAPER_ACTIONS.ruled, PAPER_ACTIONS.rippedNotebook, PAPER_ACTIONS.graph,
      PAPER_ACTIONS.blueprint, PAPER_ACTIONS.dotCanvas, PAPER_ACTIONS.kraftFiber, PAPER_ACTIONS.handmade,
    ] : []);
    expect(Object.keys(PAPER_ACTIONS).sort()).toEqual(Object.keys(PAPER_PRESETS).sort());
  });

  it("keeps Copy code in the Code section, after the format and animation, as the same copy button", () => {
    const code = paperControlSections.find((s) => s.id === "code")!;
    expect(Object.keys(code.controls)).toEqual(["codeFormat", "codeAnimation", "copyCode"]);
    expect(byTarget(PAPER_TARGETS.copyCode)).toMatchObject({ defaultValue: null, label: false, type: PAPER_COPY_CONTROL });
  });
});
