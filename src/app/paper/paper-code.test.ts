import ts from "typescript";
import { describe, expect, it } from "vitest";

import { buildCodeSnippet } from "./paper-code";
import { buildSheet } from "./paper-sheet";
import { PAPER_DEFAULTS, PAPER_PRESETS, readPaperParams, type CodeAnimation, type CodeFormat, type PaperParams } from "./paper-values";

const W = 2000;
const H = 1300;
const torn = { torn: true, tornBottom: true, tornLeft: true, tornRight: true, tornTop: true } as const;

function snippet(over: Partial<PaperParams>, format: CodeFormat = "html", animation: CodeAnimation = "draw") {
  const p: PaperParams = { ...PAPER_DEFAULTS, codeAnimation: animation, codeFormat: format, grain: 0, ...over };
  return buildCodeSnippet(buildSheet(p, W, H), p);
}
const idsOf = (text: string) => [...text.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const styleOpen = "<" + "style";

/** Tags open and close in order (comments, text and JSX fragments are ignored). */
function balanced(markup: string): boolean {
  const stack: string[] = [];
  for (const m of markup.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|\{\{[^}]*\}\}|[^>"'])*?)(\/?)>/g)) {
    if (m[4]) continue;
    if (m[1]) {
      if (stack.pop() !== m[2]) return false;
    } else stack.push(m[2]);
  }
  return stack.length === 0;
}

describe("HTML snippet", () => {
  it("is an inline svg at origin 0,0 with the sheet's viewBox and a unique id on every line", () => {
    const text = snippet({ lineCount: 18, type: "lines" });
    expect(text).toContain('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 1300"');
    expect(text).toContain('id="line-01"');
    expect(text).toContain('id="line-18"');
    expect(text).toContain('d="M0 0L2000 0L2000 1300L0 1300Z"');
    expect(balanced(text)).toBe(true);
    expect(text).not.toMatch(/\{\{(?:title|css|svg|#style|\/style)\}\}/);
  });

  it("has no style block with animation None", () => {
    expect(snippet({ type: "lines" }, "html", "none")).not.toContain(styleOpen);
    expect(snippet({ type: "lines" }, "html", "none")).not.toContain("--i");
  });

  it("Fade in and Draw in each add one style block, reduced-motion safe, with a delay from --i on each mark", () => {
    for (const animation of ["fade", "draw"] as const) {
      const text = snippet({ lineCount: 18, type: "lines" }, "html", animation);
      expect(text.split(styleOpen)).toHaveLength(2);
      expect(text).toContain("@media (prefers-reduced-motion: no-preference)");
      expect(text).toContain("animation-delay: calc(var(--i, 0) * 20ms)");
      expect(text).toMatch(/id="line-01"[^>]*style="--i:0"/);
      expect(text).toMatch(/id="line-18"[^>]*style="--i:17"/);
    }
    expect(snippet({ type: "lines" }, "html", "fade")).toContain("@keyframes paper-fade");
    const draw = snippet({ type: "lines" }, "html", "draw");
    expect(draw).toContain("@keyframes paper-draw");
    expect(draw).toContain("stroke-dasharray: 1 2");
    expect(draw).toContain("stroke-dashoffset");
  });

  it("draws dots in with a scale from their own centre, staggered by row (the row group carries --i, the dots inherit)", () => {
    const text = snippet({ dotColumns: 5, dotRows: 4, rotation: 0, squareSpacing: false, type: "dots" }, "html", "draw");
    expect(text).toContain("transform-box: fill-box");
    expect(text).toContain("transform-origin: center");
    expect(text).toMatch(/id="dot-row-03"[^>]*data-row="2"[^>]*style="--i:2"/);
    expect(text).not.toMatch(/<circle[^>]*style=/);
  });

  it("grid columns come before rows in the stagger", () => {
    const text = snippet({ columns: 4, rotation: 0, rows: 3, squareSpacing: false, type: "grid" }, "html", "draw");
    expect(text).toMatch(/id="col-04"[^>]*style="--i:3"/);
    expect(text).toMatch(/id="row-01"[^>]*style="--i:4"/);
  });

  it("keeps the whole animation short: step is 20 ms, and shrinks so 3,000 fibers still finish in about 1.5 s", () => {
    expect(snippet({ lineCount: 18, type: "lines" })).toContain("* 20ms)");
    const fibers = snippet({ fiberCount: 3000, type: "fibers" });
    const step = Number(/\* ([\d.]+)ms\)/.exec(fibers)![1]);
    expect(step).toBeLessThan(1);
    expect(step * 3000).toBeLessThanOrEqual(1500 + 1);
  });

  it("includes the clip path for a torn sheet, with ids that are unique per sheet", () => {
    const a = snippet({ ...torn, rimWidth: 8, type: "lines" });
    const b = snippet({ ...torn, edgeSeed: 9, rimWidth: 8, type: "lines" });
    expect(a).toContain("<clipPath");
    const clipId = /<clipPath id="(paper-clip-[a-z0-9]+)"/.exec(a)![1];
    expect(a).toContain(`clip-path="url(#${clipId})"`);
    expect(snippet({ ...torn, rimWidth: 8, type: "lines" })).toContain(clipId);
    expect(b).not.toContain(clipId);
    const ids = idsOf(a);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps grain as a filter whose id is also suffixed", () => {
    const text = snippet({ grain: 50, type: "lines" });
    const filterId = /<filter[^>]* id="(paper-grain-filter-[a-z0-9]+)"/.exec(text)![1];
    expect(text).toContain(`filter="url(#${filterId})"`);
  });

  it("stays small: 400 lines under 120 KB", () => {
    expect(snippet({ lineCount: 400, rotation: 90, type: "lines" }).length).toBeLessThan(120_000);
  });
});

describe("React snippet", () => {
  it("is a PaperSheet component with camel-case attributes and className", () => {
    const text = snippet({ lineCount: 5, type: "lines" }, "react", "none");
    expect(text).toContain("export function PaperSheet()");
    expect(text).toContain('className="paper-line"');
    expect(text).toContain("strokeWidth=");
    expect(text).toContain("strokeOpacity=");
    expect(text).not.toContain("class=");
    expect(text).not.toContain("stroke-width");
    expect(text).not.toContain("stroke-opacity");
    expect(text).not.toContain(styleOpen);
    expect(text).toContain('data-index="0"');
    expect(text).toContain('pathLength="1"');
    expect(text).not.toContain("{{");
  });

  it("writes the stagger as a style object and the css inside a template literal", () => {
    const text = snippet({ lineCount: 5, type: "lines" }, "react", "draw");
    expect(text).toContain('style={{ "--i": 0 }}');
    expect(text).toContain('style={{ "--i": 4 }}');
    expect(text).toContain(styleOpen + ">{`");
    expect(text).toContain("`}</style>");
    expect(text).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(text).not.toContain('style="--i');
  });

  it("uses clipPath and a suffixed clip id for a torn sheet", () => {
    const text = snippet({ ...torn, rimWidth: 8, type: "lines" }, "react", "none");
    expect(text).toContain("<clipPath");
    expect(text).toMatch(/clipPath="url\(#paper-clip-[a-z0-9]+\)"/);
    expect(text).not.toContain("clip-path");
  });
});

describe("every preset, format and animation", () => {
  it("writes balanced markup with unique ids and no leftovers", () => {
    for (const [name, values] of Object.entries(PAPER_PRESETS)) {
      for (const format of ["html", "react"] as const) {
        for (const animation of ["none", "fade", "draw"] as const) {
          const p = { ...readPaperParams(values), codeAnimation: animation, codeFormat: format };
          const text = buildCodeSnippet(buildSheet(p, W, H), p);
          const label = `${name} ${format} ${animation}`;
          const ids = idsOf(text);
          expect(new Set(ids).size, label).toBe(ids.length);
          expect(balanced(text.replace(/<style[\s\S]*?<\/style>/g, "")), label).toBe(true);
          expect(text, label).not.toMatch(/undefined|NaN|\{\{(?:title|css|svg|#style|\/style)\}\}/);
          for (const ref of text.matchAll(/url\(#([^)]+)\)/g)) expect(ids, label).toContain(ref[1]);
        }
      }
    }
  });
});

describe("React snippet is real JSX", () => {
  // The balanced-tag check above cannot see a bad attribute or a broken template literal; the TypeScript parser can.
  const syntaxErrors = (code: string): string[] =>
    (ts.transpileModule(code, { compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true, fileName: "PaperSheet.tsx" }).diagnostics ?? []).map((d) =>
      ts.flattenDiagnosticMessageText(d.messageText, " "),
    );

  it("rejects broken JSX, so the check can fail", () => {
    expect(syntaxErrors("export function A() { return (<svg><line x1=1 /></svg>); }").length).toBeGreaterThan(0);
    expect(syntaxErrors("export function A() { return (<svg><g></svg>); }").length).toBeGreaterThan(0);
  });

  it("parses for every preset and animation", () => {
    for (const [name, values] of Object.entries(PAPER_PRESETS)) {
      for (const animation of ["none", "fade", "draw"] as const) {
        const p = { ...readPaperParams(values), codeAnimation: animation, codeFormat: "react" as const };
        expect(syntaxErrors(buildCodeSnippet(buildSheet(p, W, H), p)), `${name} ${animation}`).toEqual([]);
      }
    }
  });
});
