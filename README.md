# paper-style

A [Toolcraft](https://github.com/pixel-point/toolcraft) app that makes paper backgrounds.

- One sheet, one pattern: **Lines**, **Grid**, **Dots** (like a FigJam canvas) or **Fibers**, each with a typed count.
- Rotation, per-side padding, paper color, line color and opacity.
- **Noise** (its own on/off switch) and an optional **Ripped edge** (its own on/off switch) with a lighter rim.
- Eight presets: Blue Notebook, Ruled, Ripped Notebook, Graph, Blueprint, Dot Canvas, Kraft Fiber, Handmade.
- Export **PNG**, **JPG** and **SVG**. In the SVG every line, dot or fiber is its own element with an `id`, a class and `data-index`, ready to animate.
- **Copy code** puts the sheet on the clipboard as inline HTML or a React component with a starter animation (None, Fade in, Draw in).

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
