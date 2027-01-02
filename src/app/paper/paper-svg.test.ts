import { describe, expect, it } from "vitest";

import { buildSheet, estimateSvgBytes } from "./paper-sheet";
import { buildSvgNodes, serializeSvg, type SvgNode } from "./paper-svg";
import { PAPER_DEFAULTS, PAPER_PRESETS, readPaperParams, type PaperParams } from "./paper-values";

const W = 2000;
const H = 1300;
const params = (over: Partial<PaperParams>): PaperParams => ({ ...PAPER_DEFAULTS, grain: 0, ...over });
const nodesFor = (p: PaperParams, ox = 0, oy = 0) => buildSvgNodes(buildSheet(p, W, H), p, ox, oy);
const build = (over: Partial<PaperParams>, ox = 0, oy = 0) => nodesFor(params(over), ox, oy);

function flatten(nodes: readonly SvgNode[]): SvgNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children ?? [])]);
}
const byId = (nodes: readonly SvgNode[], id: string) => flatten(nodes).find((n) => n.attrs.id === id);
const named = (nodes: readonly SvgNode[], name: string) => flatten(nodes).filter((n) => n.name === name);
const torn = { torn: true, tornBottom: true, tornLeft: true, tornRight: true, tornTop: true } as const;

describe("the Padding switch in the SVG", () => {
  it("reports the padding that is applied: the four values while on, zeros while off", () => {
    const padded = { padBottom: 20, padLeft: 40, padRight: 30, padTop: 10, type: "lines" as const };
    expect(byId(build({ ...padded }), "paper-lines")!.attrs["data-padding"]).toBe("10 30 20 40");
    expect(byId(build({ ...padded, padOn: false }), "paper-lines")!.attrs["data-padding"]).toBe("0 0 0 0");
  });
});

describe("Lines", () => {
  it("makes one g#paper-lines holding one line per line, each with its own id, class, index and style", () => {
    const nodes = build({ lineCount: 18, type: "lines" });
    const group = byId(nodes, "paper-lines")!;
    expect(group.name).toBe("g");
    expect(group.children).toHaveLength(18);
    group.children!.forEach((line, i) => {
      expect(line.name).toBe("line");
      expect(line.attrs).toMatchObject({
        class: "paper-line",
        "data-index": String(i),
        id: `line-${String(i + 1).padStart(2, "0")}`,
        pathLength: "1",
        stroke: "#0065ED",
        "stroke-opacity": "0.35",
        "stroke-width": "3",
      });
      for (const key of ["x1", "y1", "x2", "y2"]) expect(Number.isFinite(Number(line.attrs[key]))).toBe(true);
    });
  });

  it("carries the count, rotation and padding on the pattern group", () => {
    const group = byId(build({ lineCount: 18, padBottom: 4, padLeft: 3, padRight: 2, padTop: 1, rotation: 33, type: "lines" }), "paper-lines")!;
    expect(group.attrs).toMatchObject({ "data-count": "18", "data-padding": "1 2 4 3", "data-rotation": "33", "data-type": "lines" });
  });

  it("shifts every coordinate by the origin", () => {
    const at0 = byId(build({ lineCount: 5, type: "lines" }), "line-01")!;
    const shifted = byId(build({ lineCount: 5, type: "lines" }, -1000, -650), "line-01")!;
    expect(Number(shifted.attrs.x1) - Number(at0.attrs.x1)).toBeCloseTo(-1000, 1);
    expect(Number(shifted.attrs.y1) - Number(at0.attrs.y1)).toBeCloseTo(-650, 1);
    const d0 = byId(build({ type: "lines" }), "paper-sheet")!.attrs.d;
    const d1 = byId(build({ type: "lines" }, -1000, -650), "paper-sheet")!.attrs.d;
    expect(d0.startsWith("M0 0")).toBe(true);
    expect(d1.startsWith("M-1000 -650")).toBe(true);
  });
});

describe("Grid, Dots and Fibers", () => {
  it("Grid has g#paper-cols (col-01...) and g#paper-rows (row-01...)", () => {
    const nodes = build({ columns: 6, rotation: 0, rows: 4, squareSpacing: false, type: "grid" });
    expect(byId(nodes, "paper-cols")!.children!.map((n) => n.attrs.id)).toEqual(["col-01", "col-02", "col-03", "col-04", "col-05", "col-06"]);
    expect(byId(nodes, "paper-rows")!.children!.map((n) => n.attrs.id)).toEqual(["row-01", "row-02", "row-03", "row-04"]);
    expect(byId(nodes, "paper-grid")!.attrs["data-count"]).toBe("10");
  });

  it("Dots are circles grouped by row, with the fill on the group", () => {
    const nodes = build({ dotColumns: 5, dotRows: 3, dotSize: 6, lineColor: "#B4B8C2", lineOpacity: 1, rotation: 0, squareSpacing: false, type: "dots" });
    const dots = byId(nodes, "paper-dots")!;
    expect(dots.attrs).toMatchObject({ fill: "#B4B8C2", "fill-opacity": "1" });
    expect(dots.children!.map((g) => g.attrs.id)).toEqual(["dot-row-01", "dot-row-02", "dot-row-03"]);
    const first = byId(nodes, "dot-01-01")!;
    expect(first.name).toBe("circle");
    expect(first.attrs).toMatchObject({ class: "paper-dot", "data-col": "0", "data-row": "0", r: "3" });
    expect(Number(first.attrs.cx)).toBeCloseTo(200, 1);
    expect(byId(nodes, "dot-row-02")!.children).toHaveLength(5);
    expect(dots.attrs["data-count"]).toBe("15");
  });

  it("Fibers are path#fiber-001... with d and pathLength, stroke set once on the group", () => {
    const nodes = build({ fiberCount: 12, type: "fibers" });
    const group = byId(nodes, "paper-fibers")!;
    expect(group.attrs).toMatchObject({ fill: "none", "stroke-linecap": "round", "stroke-width": "3" });
    expect(group.children).toHaveLength(12);
    expect(group.children![0].attrs).toMatchObject({ class: "paper-fiber", "data-index": "0", id: "fiber-001", pathLength: "1" });
    expect(group.children![0].attrs.d).toMatch(/^M[-\d. ]+Q[-\d. ]+$/);
  });
});

describe("whole tree", () => {
  it("has unique ids for every preset, with every reference resolving", () => {
    for (const [name, values] of Object.entries(PAPER_PRESETS)) {
      for (const grainInSvg of [true, false]) {
        const p = { ...readPaperParams(values), grainInSvg };
        const all = flatten(nodesFor(p));
        const ids = all.map((n) => n.attrs.id).filter(Boolean);
        expect(new Set(ids).size, name).toBe(ids.length);
        for (const node of all) {
          for (const value of Object.values(node.attrs)) {
            const ref = /url\(#([^)]+)\)/.exec(value)?.[1];
            if (ref) expect(ids, `${name}: ${value}`).toContain(ref);
          }
          if (node.attrs.href) expect(ids).toContain(node.attrs.href.replace("#", ""));
        }
      }
    }
  });

  it("always has at least one visible primitive, even with absurd padding", () => {
    const all = flatten(build({ padBottom: 5000, padTop: 5000, paperFill: false, type: "lines" }));
    expect(all.filter((n) => ["line", "circle", "path", "rect"].includes(n.name)).length).toBeGreaterThan(0);
    expect(named(build({ padBottom: 5000, padLeft: 5000, padRight: 5000, padTop: 5000, lineCount: 19, type: "lines" }), "line")).toHaveLength(19);
  });

  it("writes numbers with at most two decimals", () => {
    const text = serializeSvg(build({ ...torn, fiberCount: 50, rotation: 37, type: "fibers" }));
    expect(text).not.toMatch(/\d\.\d{3,}/);
  });
});

describe("clip, rim and paper fill", () => {
  it("a straight sheet has no clipPath and no clip-path attribute", () => {
    const all = flatten(build({ torn: false, type: "lines" }));
    expect(all.some((n) => n.name === "clipPath")).toBe(false);
    expect(all.some((n) => "clip-path" in n.attrs)).toBe(false);
    expect(all.some((n) => n.attrs.id === "paper-rim")).toBe(false);
  });

  it("a torn sheet with a rim draws the rim first, then the paper, then the marks inside the clip group", () => {
    const nodes = build({ ...torn, rimWidth: 8, type: "lines" });
    const order = nodes.map((n) => n.attrs.id ?? n.name);
    expect(order.indexOf("paper-rim")).toBeLessThan(order.indexOf("paper-sheet"));
    expect(nodes[0].name).toBe("defs");
    const clip = byId(nodes, "paper-clip")!;
    expect(clip.name).toBe("clipPath");
    expect(clip.children![0].name).toBe("path");
    const group = nodes.find((n) => n.attrs["clip-path"] === "url(#paper-clip)")!;
    expect(group).toBeDefined();
    expect(flatten([group]).some((n) => n.attrs.id === "paper-lines")).toBe(true);
    expect(order.indexOf("paper-sheet")).toBeLessThan(nodes.indexOf(group));
    expect(byId(nodes, "paper-rim")!.attrs.fill).not.toBe(byId(nodes, "paper-sheet")!.attrs.fill);
  });

  it("with Paper fill off and a torn edge the marks stay clipped, nothing refers to a missing element", () => {
    const nodes = build({ ...torn, paperFill: false, grain: 60, rimWidth: 8, type: "lines" });
    const all = flatten(nodes);
    const ids = all.map((n) => n.attrs.id).filter(Boolean);
    expect(ids).not.toContain("paper-sheet");
    expect(ids).not.toContain("paper-rim");
    expect(ids).not.toContain("paper-grain");
    expect(ids).toContain("paper-clip");
    for (const node of all) for (const value of Object.values(node.attrs)) {
      const ref = /url\(#([^)]+)\)/.exec(value)?.[1];
      if (ref) expect(ids).toContain(ref);
    }
    expect(nodes.some((n) => n.attrs["clip-path"] === "url(#paper-clip)")).toBe(true);
  });
});

describe("grain", () => {
  const withGrain = (over: Partial<PaperParams>) => nodesFor({ ...params({ type: "lines", ...over }), grain: 50 });

  it("is a paper-coloured rect with the filter, placed after the paper and before the marks", () => {
    const nodes = withGrain({});
    const rect = byId(nodes, "paper-grain")!;
    expect(rect.name).toBe("rect");
    expect(rect.attrs).toMatchObject({ fill: "#398CF4", filter: "url(#paper-grain-filter)", height: "1300", width: "2000" });
    const filter = byId(nodes, "paper-grain-filter")!;
    expect(filter.name).toBe("filter");
    expect(filter.children!.map((n) => n.name)).toEqual(["feTurbulence", "feColorMatrix", "feComposite"]);
    const order = nodes.map((n) => n.attrs.id ?? n.name);
    expect(order.indexOf("paper-sheet")).toBeLessThan(order.indexOf("paper-grain"));
    expect(order.indexOf("paper-grain")).toBeLessThan(order.indexOf("paper-lines"));
  });

  it("sits inside the clip group when torn", () => {
    const nodes = withGrain({ ...torn });
    const group = nodes.find((n) => n.attrs["clip-path"] === "url(#paper-clip)")!;
    expect(flatten([group]).some((n) => n.attrs.id === "paper-grain")).toBe(true);
    expect(nodes.some((n) => n.attrs.id === "paper-grain")).toBe(false);
  });

  it("is absent at Grain 0, with Grain in SVG off, and without a paper fill", () => {
    expect(byId(build({ type: "lines" }), "paper-grain")).toBeUndefined();
    expect(byId(nodesFor({ ...params({ type: "lines" }), grain: 50, grainInSvg: false }), "paper-grain-filter")).toBeUndefined();
    expect(byId(withGrain({ paperFill: false }), "paper-grain")).toBeUndefined();
  });

  it("is absent while the Noise switch is off, whatever the Amount", () => {
    const off = withGrain({ grainOn: false });
    expect(byId(off, "paper-grain")).toBeUndefined();
    expect(byId(off, "paper-grain-filter")).toBeUndefined();
    expect(byId(withGrain({ grainOn: true }), "paper-grain-filter")).toBeDefined();
  });

  it("gets stronger with Grain", () => {
    const gain = (grain: number) => Number(byId(nodesFor({ ...params({ type: "lines" }), grain }), "paper-grain-filter")!.children![2].attrs.k3);
    expect(gain(100)).toBeCloseTo(gain(50) * 2, 3);
    expect(gain(50)).toBeGreaterThan(0);
  });
});

describe("serializeSvg and the size estimate", () => {
  it("writes nested markup with self-closing leaves and escapes attribute values", () => {
    const text = serializeSvg([{ attrs: { id: "a", "data-x": 'q"<&' }, children: [{ attrs: { x1: "0" }, name: "line" }], name: "g" }]);
    expect(text).toBe('<g id="a" data-x="q&quot;&lt;&amp;"><line x1="0"/></g>');
  });

  it("estimateSvgBytes is within 20% of the real size", () => {
    const cases: Partial<PaperParams>[] = [
      { lineCount: 400, rotation: 90, type: "lines" },
      { columns: 100, rotation: 0, squareSpacing: true, type: "grid" },
      { dotColumns: 100, dotRows: 100, rotation: 0, squareSpacing: false, type: "dots" },
      { fiberCount: 3000, type: "fibers" },
      { ...torn, grain: 50, lineCount: 30, type: "lines" },
      { ...torn, fiberCount: 600, grain: 50, type: "fibers" },
    ];
    for (const over of cases) {
      const p = { ...params(over), grain: over.grain ?? 0 };
      const sheet = buildSheet(p, W, H);
      const actual = serializeSvg(buildSvgNodes(sheet, p, -1000, -650)).length;
      const estimate = estimateSvgBytes(sheet, p);
      expect(Math.abs(estimate - actual) / actual, `${JSON.stringify(over)}: estimate ${estimate} vs actual ${actual}`).toBeLessThan(0.2);
    }
  });
});
