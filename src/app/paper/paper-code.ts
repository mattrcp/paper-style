// "Copy code": the sheet as an inline SVG (HTML or a React component) with an optional starter animation.
// The text is for the clipboard, so unlike the runtime's SVG export it may carry a style block and --i delays.
// The two wrappers live in snippet/*.txt so that clipboard text is plain visible data, not code that injects styles.
import { fmt } from "./paper-geometry";
import { type Sheet } from "./paper-sheet";
import { buildSvgNodes, type SvgNode } from "./paper-svg";
import type { PaperParams } from "./paper-values";
import htmlTemplate from "./snippet/html.txt?raw";
import reactTemplate from "./snippet/react.txt?raw";

const DURATION_MS = { draw: 900, fade: 600, pop: 500 } as const;
const MAX_STEP_MS = 20;
const TOTAL_STAGGER_MS = 1500;
const STAGGERED = new Set(["paper-line", "paper-col", "paper-row", "paper-fiber"]);

/** Short stable hash of the look, so two different sheets on one page never share a clip or filter id. */
function lookHash(params: PaperParams): string {
  const { codeAnimation: _a, codeFormat: _f, ...look } = params;
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(look)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(36).padStart(6, "0");
}

function renameIds(nodes: readonly SvgNode[], suffix: string): SvgNode[] {
  const swap = (value: string) => value.replace(/url\(#(paper-clip|paper-grain-filter)\)/g, `url(#$1-${suffix})`);
  return nodes.map((n) => ({
    attrs: Object.fromEntries(Object.entries(n.attrs).map(([k, v]) => [k, k === "id" && (v === "paper-clip" || v === "paper-grain-filter") ? `${v}-${suffix}` : swap(v)])),
    ...(n.children ? { children: renameIds(n.children, suffix) } : {}),
    name: n.name,
  }));
}

/** Adds `--i` (the animation order) to every mark; dots take it from their row group; rows follow the columns. */
function withStagger(nodes: readonly SvgNode[], columns: number): SvgNode[] {
  return nodes.map((n) => {
    const classes = (n.attrs.class ?? "").split(" ");
    let order: number | null = null;
    if (classes.some((c) => STAGGERED.has(c))) order = Number(n.attrs["data-index"]) + (classes.includes("paper-row") ? columns : 0);
    else if (classes.includes("paper-dot-row")) order = Number(n.attrs["data-row"]);
    return {
      attrs: order === null ? n.attrs : { ...n.attrs, style: `--i:${order}` },
      ...(n.children ? { children: withStagger(n.children, columns) } : {}),
      name: n.name,
    };
  });
}

function animationCss(params: PaperParams, sheet: Sheet): string {
  if (params.codeAnimation === "none") return "";
  const dots = params.type === "dots";
  const units = dots ? new Set(sheet.marks.map((m) => (m.kind === "dot" ? m.row : 0))).size : sheet.marks.length;
  const step = fmt(Math.min(MAX_STEP_MS, TOTAL_STAGGER_MS / Math.max(1, units)));
  const selector = { dots: ".paper-dot", fibers: ".paper-fiber", grid: ".paper-col, .paper-row", lines: ".paper-line" }[params.type];
  const fade = params.codeAnimation === "fade";
  const name = fade ? "paper-fade" : dots ? "paper-pop" : "paper-draw";
  const duration = fade ? DURATION_MS.fade : dots ? DURATION_MS.pop : DURATION_MS.draw;
  const extra = fade ? [] : dots ? ["transform-box: fill-box;", "transform-origin: center;"] : ["stroke-dasharray: 1 2;"];
  const keyframes = fade
    ? "from { opacity: 0; }\n    to { opacity: 1; }"
    : dots
      ? "from { transform: scale(0); }\n    to { transform: scale(1); }"
      : "from { stroke-dashoffset: 1; }\n    to { stroke-dashoffset: 0; }";
  return [
    "@media (prefers-reduced-motion: no-preference) {",
    `  ${selector} {`,
    ...extra.map((line) => `    ${line}`),
    `    animation: ${name} ${duration}ms ease-out both;`,
    `    animation-delay: calc(var(--i, 0) * ${step}ms);`,
    "  }",
    `  @keyframes ${name} {`,
    `    ${keyframes}`,
    "  }",
    "}",
  ].join("\n");
}

const escapeAttr = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const camel = (key: string) => key.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());

function attrOrder(key: string): number {
  return key === "id" ? 0 : key === "style" ? 2 : 1;
}

function printAttrs(attrs: Record<string, string>, react: boolean): string {
  return Object.entries(attrs)
    .map(([key, value], index) => ({ index, key, order: attrOrder(key), value }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ key, value }) => {
      if (key === "style") {
        const [name, amount] = value.split(":");
        return react ? ` style={{ "${name}": ${amount} }}` : ` style="${escapeAttr(value)}"`;
      }
      const name = !react ? key : key === "class" ? "className" : key.startsWith("data-") || key.startsWith("aria-") ? key : camel(key);
      return ` ${name}="${escapeAttr(value)}"`;
    })
    .join("");
}

function printNodes(nodes: readonly SvgNode[], depth: number, base: number, react: boolean): string[] {
  const pad = " ".repeat(base + depth * 2);
  return nodes.flatMap((n) => {
    const open = `${pad}<${n.name}${printAttrs(n.attrs, react)}`;
    if (!n.children || n.children.length === 0) return [`${open} />`];
    return [`${open}>`, ...printNodes(n.children, depth + 1, base, react), `${pad}</${n.name}>`];
  });
}

function describe(sheet: Sheet, params: PaperParams): string {
  const count = sheet.marks.length;
  const noun = { dots: "dot", fibers: "fiber", grid: "grid line", lines: "line" }[params.type];
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The clipboard text for the chosen format and animation. The sheet sits at 0,0 and the viewBox is its size. */
export function buildCodeSnippet(sheet: Sheet, params: PaperParams): string {
  const react = params.codeFormat === "react";
  const css = animationCss(params, sheet);
  let nodes = renameIds(buildSvgNodes(sheet, params, 0, 0), lookHash(params));
  if (css) nodes = withStagger(nodes, sheet.marks.filter((m) => m.kind === "line" && m.group === "cols").length);
  const title = describe(sheet, params);
  const root: SvgNode = {
    attrs: { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${fmt(sheet.width)} ${fmt(sheet.height)}`, class: "paper-sheet", role: "img", "aria-label": `Paper sheet, ${title}` },
    children: nodes,
    name: "svg",
  };
  const svg = printNodes([root], 0, react ? 6 : 0, react).join("\n");
  const template = react ? reactTemplate : htmlTemplate;
  return template
    .replace(/\{\{#style\}\}([\s\S]*?)\{\{\/style\}\}/, () => (css ? template.match(/\{\{#style\}\}([\s\S]*?)\{\{\/style\}\}/)![1] : ""))
    .replace(/\{\{(title|css|svg)\}\}/g, (_m, key: string) => ({ css, svg, title })[key] as string);
}
