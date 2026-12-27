import { describe, expect, it } from "vitest";

import { paperRasterFrameRenderer, paperVectorFrameRenderer } from "./paper-export";
import { buildSheet } from "./paper-sheet";
import { buildSvgNodes, type SvgNode } from "./paper-svg";
import { PAPER_PRESETS, PAPER_TARGETS, readPaperParams } from "./paper-values";

type FakeNode = { append: (child: FakeNode) => void; attrs: Record<string, string>; children: FakeNode[]; name: string; setAttribute: (k: string, v: string) => void };

const frame = { height: 1300, width: 2000, x: -1000, y: -650 };

function make(name: string): FakeNode {
  const node: FakeNode = { append: (child) => void node.children.push(child), attrs: {}, children: [], name, setAttribute: (k, v) => void (node.attrs[k] = v) };
  return node;
}

function run(values: Record<string, unknown>, size = frame): FakeNode {
  const container = make("g");
  (container as unknown as { ownerDocument: unknown }).ownerDocument = { createElementNS: (_ns: string, name: string) => make(name) };
  (paperVectorFrameRenderer.renderFrame as (args: unknown) => void)({ container, frame: size, state: { values } });
  return container;
}

const toTree = (nodes: FakeNode[]): SvgNode[] =>
  nodes.map((n) => ({ attrs: n.attrs, name: n.name, ...(n.children.length ? { children: toTree(n.children) } : {}) }));

const names = (node: FakeNode): string[] => [node.name, ...node.children.flatMap(names)];
const find = (node: FakeNode, id: string): FakeNode | undefined =>
  node.attrs.id === id ? node : node.children.map((c) => find(c, id)).find(Boolean);

describe("paperVectorFrameRenderer", () => {
  it("appends exactly the tree the SVG builder makes, element for element", () => {
    for (const name of Object.keys(PAPER_PRESETS) as (keyof typeof PAPER_PRESETS)[]) {
      const values = PAPER_PRESETS[name];
      const params = readPaperParams(values);
      const expected = buildSvgNodes(buildSheet(params, frame.width, frame.height), params, frame.x, frame.y);
      expect(toTree(run(values).children), name).toEqual(expected);
    }
  });

  it("Blue Notebook is 19 line elements, each its own id, with a grain filter and no clip", () => {
    const root = run(PAPER_PRESETS.blueNotebook);
    const all = names(root);
    expect(all.filter((n) => n === "line")).toHaveLength(19);
    expect(find(root, "line-19")).toBeDefined();
    expect(find(root, "line-20")).toBeUndefined();
    expect(all).toContain("filter");
    expect(all).not.toContain("clipPath");
  });

  it("puts each line inside its group, not on the container", () => {
    const root = run(PAPER_PRESETS.blueNotebook);
    expect(root.children.some((c) => c.name === "line")).toBe(false);
    const group = find(root, "paper-lines")!;
    expect(group.children).toHaveLength(19);
    expect(group.children.every((c) => c.name === "line")).toBe(true);
  });

  it("Ripped Notebook adds a clipPath and a clipped content group", () => {
    const root = run(PAPER_PRESETS.rippedNotebook);
    expect(names(root)).toContain("clipPath");
    expect(find(root, "paper-content")!.attrs["clip-path"]).toBe("url(#paper-clip)");
  });

  it("Dot Canvas is one circle per dot", () => {
    const params = readPaperParams(PAPER_PRESETS.dotCanvas);
    const dots = buildSheet(params, frame.width, frame.height).marks.length;
    expect(names(run(PAPER_PRESETS.dotCanvas)).filter((n) => n === "circle")).toHaveLength(dots);
  });

  it("shifts the paper by the frame origin and sizes it to the frame", () => {
    const at = (x: number, y: number, width: number, height: number) =>
      find(run({ ...PAPER_PRESETS.blueNotebook }, { height, width, x, y }), "paper-sheet")!.attrs.d;
    expect(at(-1000, -650, 2000, 1300)).toBe("M-1000 -650L1000 -650L1000 650L-1000 650Z");
    expect(at(0, 0, 800, 600)).toBe("M0 0L800 0L800 600L0 600Z");
  });

  it("Paper fill off leaves no paper, grain or clip behind, only the marks", () => {
    const root = run({ ...PAPER_PRESETS.rippedNotebook, [PAPER_TARGETS.paperFill]: false });
    expect(find(root, "paper-sheet")).toBeUndefined();
    expect(find(root, "paper-grain")).toBeUndefined();
    expect(find(root, "paper-rim")).toBeUndefined();
    expect(names(root).filter((n) => n === "line").length).toBeGreaterThan(0);
  });

  it("never writes an image, style, script or animation element", () => {
    for (const name of Object.keys(PAPER_PRESETS) as (keyof typeof PAPER_PRESETS)[]) {
      expect(names(run(PAPER_PRESETS[name])).join(" "), name).not.toMatch(/image|style|script|animate|foreignObject|\bset\b/);
    }
  });

  it("reads the stored controls, so a later edit changes the export", () => {
    const grid = run({ ...PAPER_PRESETS.blueNotebook, [PAPER_TARGETS.type]: "grid", [PAPER_TARGETS.columns]: 4, [PAPER_TARGETS.squareSpacing]: false, [PAPER_TARGETS.rows]: 3 });
    expect(find(grid, "col-04")).toBeDefined();
    expect(find(grid, "col-05")).toBeUndefined();
    expect(find(grid, "row-03")).toBeDefined();
  });

  it("is named for the app", () => {
    expect(paperVectorFrameRenderer.baseFileName).toBe("paper-style");
    expect(paperRasterFrameRenderer.baseFileName).toBe("paper-style");
  });
});

describe("paperRasterFrameRenderer", () => {
  it("paints the sheet into the export frame, starting at the frame origin", () => {
    const calls: [string, unknown[]][] = [];
    const context = new Proxy({ getTransform: () => ({ a: 1, b: 0 }) } as Record<string, unknown>, {
      get: (target, prop: string) => (prop in target ? target[prop] : (...args: unknown[]) => void calls.push([prop, args])),
      set: () => true,
    });
    (paperRasterFrameRenderer.renderFrame as (args: unknown) => void)({
      context,
      frame,
      rendererPipeline: null,
      state: { values: { ...PAPER_PRESETS.blueNotebook, [PAPER_TARGETS.grain]: 0 } },
    });
    const moves = calls.filter(([name]) => name === "moveTo");
    expect(moves.length).toBeGreaterThanOrEqual(19);
    // The paper's first corner sits at the frame's top-left, and every line starts inside the frame.
    expect(moves[0]![1]).toEqual([-1000, -650]);
    for (const [, [x, y]] of moves.slice(1) as [string, [number, number]][]) {
      expect(x).toBeGreaterThanOrEqual(-1000);
      expect(x).toBeLessThanOrEqual(1000);
      expect(y).toBeGreaterThanOrEqual(-650);
      expect(y).toBeLessThanOrEqual(650);
    }
    expect(calls.filter(([name]) => name === "stroke")).toHaveLength(19);
  });
});
