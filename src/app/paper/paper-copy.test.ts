import { describe, expect, it } from "vitest";

import { buildEdgeSvg, buildPatternSvg } from "./paper-copy";
import { polygonPath } from "./paper-geometry";
import { buildSheet, mixToWhite } from "./paper-sheet";
import { PAPER_DEFAULTS, type PaperParams } from "./paper-values";

const W = 2000;
const H = 1300;
const HEADER = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
const params = (over: Partial<PaperParams>): PaperParams => ({ ...PAPER_DEFAULTS, ...over });
const sheetOf = (over: Partial<PaperParams>) => {
  const p = params(over);
  return { p, sheet: buildSheet(p, W, H) };
};
const pattern = (over: Partial<PaperParams> = {}) => {
  const { p, sheet } = sheetOf(over);
  return buildPatternSvg(sheet, p);
};
const edge = (over: Partial<PaperParams> = {}) => {
  const { p, sheet } = sheetOf(over);
  return buildEdgeSvg(sheet, p);
};
const count = (svg: string, needle: RegExp) => (svg.match(needle) ?? []).length;
const ripped = { torn: true, tornBottom: true, tornLeft: true, tornRight: true, tornTop: true } as const;

/** Every open tag is closed in order: a well-formedness check that needs no DOM. */
function balanced(svg: string): boolean {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g)) {
    const [, closing, name, selfClosing] = m;
    if (selfClosing) continue;
    if (closing) {
      if (stack.pop() !== name) return false;
    } else stack.push(name!);
  }
  return stack.length === 0;
}

describe("buildPatternSvg", () => {
  it("is a standalone SVG the size of the sheet, so a paste lands on the sheet's own frame", () => {
    const svg = pattern();
    expect(svg.startsWith(HEADER)).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(balanced(svg)).toBe(true);
  });

  it("holds one line per line, each with the id Figma will show as its layer name", () => {
    const svg = pattern();
    expect(count(svg, /<line /g)).toBe(19);
    expect(svg).toContain('id="line-01"');
    expect(svg).toContain('id="line-19"');
    expect(svg).not.toContain('id="line-20"');
    expect(svg).toContain('stroke="#0065ED"');
    expect(svg).toContain('stroke-opacity="0.35"');
  });

  it("draws no paper, rim, noise or rectangle, so only the style is copied", () => {
    const svg = pattern({ grain: 90, grainOn: true, ...ripped });
    expect(svg).not.toMatch(/paper-sheet|paper-rim|paper-grain|<filter|<rect/);
  });

  it("does not change with the paper or noise settings", () => {
    const plain = pattern({ grainOn: false, paperColor: "#112233", paperFill: false });
    const busy = pattern({ grain: 90, grainInSvg: true, grainOn: true, paperColor: "#FFEEDD", paperFill: true });
    expect(plain).toBe(busy);
  });

  it("follows the padding, and ignores it while the Padding switch is off", () => {
    const off = pattern({ padLeft: 200, padOn: false });
    expect(off).toBe(pattern({ padLeft: 0 }));
    expect(off).not.toBe(pattern({ padLeft: 200, padOn: true }));
  });

  it("copies a Grid as its columns and rows", () => {
    const svg = pattern({ columns: 4, rows: 3, squareSpacing: false, type: "grid" });
    expect(count(svg, /<line /g)).toBe(7);
    expect(svg).toContain('id="col-04"');
    expect(svg).toContain('id="row-03"');
    expect(balanced(svg)).toBe(true);
  });

  it("copies Dots as circles grouped by row", () => {
    const svg = pattern({ dotColumns: 5, dotRows: 4, squareSpacing: false, type: "dots" });
    expect(count(svg, /<circle /g)).toBe(20);
    expect(svg).toContain('id="dot-row-04"');
    expect(svg).toContain('id="dot-04-05"');
  });

  it("copies Fibers as paths", () => {
    const svg = pattern({ fiberCount: 12, type: "fibers" });
    expect(count(svg, /id="fiber-\d{3}"/g)).toBe(12);
    expect(count(svg, /<path /g)).toBe(12);
  });

  it("is cut to the ripped edge with a clip path, the way the sheet shows it", () => {
    const { p, sheet } = sheetOf({ ...ripped });
    const svg = buildPatternSvg(sheet, p);
    expect(svg).toContain(`<clipPath id="paper-clip"><path d="${polygonPath(sheet.outline.polygon, 0, 0)}"/></clipPath>`);
    expect(svg).toContain('clip-path="url(#paper-clip)"');
    expect(svg).toContain('id="paper-content"');
    expect(balanced(svg)).toBe(true);
  });

  it("has no clip path on a straight sheet", () => {
    expect(pattern()).not.toMatch(/clipPath|clip-path/);
  });
});

describe("buildEdgeSvg", () => {
  it("is a standalone SVG on the same frame as the pattern, so the two paste in line", () => {
    const svg = edge({ ...ripped });
    expect(svg.startsWith(HEADER)).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(balanced(svg)).toBe(true);
  });

  it("is the ripped paper shape: the lighter rim under the outline, in the paper color", () => {
    const { p, sheet } = sheetOf({ ...ripped, paperColor: "#C9A472", rimWidth: 10 });
    const svg = buildEdgeSvg(sheet, p);
    expect(sheet.outline.torn).toBe(true);
    expect(svg).toContain(`<path d="${polygonPath(sheet.outline.polygon, 0, 0)}" fill="#C9A472" id="paper-sheet"/>`);
    expect(svg).toContain(`fill="${mixToWhite("#C9A472", 0.35)}" id="paper-rim"`);
    expect(svg.indexOf('id="paper-rim"')).toBeLessThan(svg.indexOf('id="paper-sheet"'));
  });

  it("holds nothing but the shape: no lines, dots, fibers, clip, noise or rectangle", () => {
    const svg = edge({ ...ripped, grain: 90, grainOn: true });
    expect(svg).not.toMatch(/<line |<circle|paper-grain|<filter|<rect|clipPath|paper-content/);
    expect(count(svg, /<path /g)).toBe(2);
  });

  it("leaves the rim out when the Rim is 0", () => {
    const svg = edge({ ...ripped, rimWidth: 0 });
    expect(svg).not.toContain("paper-rim");
    expect(count(svg, /<path /g)).toBe(1);
  });

  it("does not depend on the Paper fill or Noise switches or on the pattern type", () => {
    const a = edge({ ...ripped, grainOn: false, paperFill: false, type: "lines" });
    const b = edge({ ...ripped, grain: 80, grainOn: true, paperFill: true, type: "fibers" });
    expect(a).toBe(b);
  });

  it("is still a valid shape, the plain sheet, when the edge is not ripped", () => {
    const { p, sheet } = sheetOf({ torn: false });
    const svg = buildEdgeSvg(sheet, p);
    expect(sheet.outline.torn).toBe(false);
    expect(svg).toContain(`d="${polygonPath(sheet.outline.polygon, 0, 0)}"`);
    expect(balanced(svg)).toBe(true);
  });
});
