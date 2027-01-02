# paper-style

A [Toolcraft](https://github.com/pixel-point/toolcraft) app that makes paper backgrounds.

- One sheet, one pattern: **Lines**, **Grid**, **Dots** (like a FigJam canvas) or **Fibers**, each with a typed count.
- Rotation, per-side padding (with an on/off **Padding** switch that keeps your values), paper color, line color and opacity.
- **Noise** (its own on/off switch) and an optional **Ripped edge** (its own on/off switch) with a lighter rim.
- Eight presets: Blue Notebook, Ruled, Ripped Notebook, Graph, Blueprint, Dot Canvas, Kraft Fiber, Handmade.
- Export **PNG**, **JPG** and **SVG**. In the SVG every line, dot or fiber is its own element with an `id`, a class and `data-index`, ready to animate.
- **Copy pattern** (end of the Pattern section) copies only the lines, grid, dots or fibers, and **Copy ripped edge** (end of the Edge section, shown while Ripped edge is on) copies only the paper shape, as plain SVG. Paste with Cmd+V in Figma; both use the same frame, so they line up.
- **Copy code** (Code section) puts the sheet on the clipboard as inline HTML or a React component with a starter animation (None, Fade in, Draw in).
- Every copy button shows it worked: the label turns to a check and "Copied" for about two seconds, then goes back. If the browser refuses the clipboard it says "Couldn't copy".

## Run

Needs Node 22.12 or newer (Vite 8).

```bash
npm install
npm run dev
```

## Checks

```bash
npm run typecheck
npm test
npm run check
npm run build
npm run verify   # first run downloads Playwright browsers
```

## Deploy

It is a static Vite app: `npm run build` writes `dist/`. On Vercel the Vite preset works as is (build command `npm run build`, output directory `dist`).
