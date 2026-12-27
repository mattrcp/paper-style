import * as React from "react";

import { useToolcraftProductSceneFrame, useToolcraftSelector, useToolcraftViewportInteractionActive } from "@/toolcraft/runtime/react";

import { backingSize } from "./paper-backing";
import styles from "./paper-canvas.module.css";
import { buildSheet, estimateSvgBytes, formatSheetWeight, HEAVY_SVG_BYTES, paintSheet } from "./paper-sheet";
import { PAPER_DEFAULTS, readPaperParams, type PaperParams } from "./paper-values";

/** The preview: the sheet itself, painted by the same code as PNG and JPG export. */
export function PaperCanvas(): React.JSX.Element | null {
  const frame = useToolcraftProductSceneFrame();
  const values = useToolcraftSelector((state) => state.values);
  const zoom = useToolcraftSelector((state) => state.canvas.zoom);
  const interacting = useToolcraftViewportInteractionActive();
  const outputRef = React.useRef<HTMLCanvasElement>(null);

  // While the view is panned or zoomed the canvas is only scaled by CSS; it sharpens again when the gesture ends.
  const settledZoom = React.useRef(zoom);
  if (!interacting) settledZoom.current = zoom;

  const width = frame.kind === "ready" ? frame.rect.width : 0;
  const height = frame.kind === "ready" ? frame.rect.height : 0;
  const renderScale = Number(values["canvas.renderScale"]) === 2 ? 2 : 1;

  // What the sheet looks like, minus the code-export choices, so changing them never repaints.
  const looks = readPaperParams(values);
  const paintKey = JSON.stringify({ ...looks, codeAnimation: PAPER_DEFAULTS.codeAnimation, codeFormat: PAPER_DEFAULTS.codeFormat });
  const params = React.useMemo(() => JSON.parse(paintKey) as PaperParams, [paintKey]);
  // Colors, opacity and the SVG-only grain switch don't move any mark, so a color drag keeps the same sheet.
  const geometryKey = JSON.stringify({ ...params, grainInSvg: true, lineColor: "", lineOpacity: 0, paperColor: "" });
  const geometry = React.useMemo(() => JSON.parse(geometryKey) as PaperParams, [geometryKey]);
  const sheet = React.useMemo(() => (width > 0 && height > 0 ? buildSheet(geometry, width, height) : null), [geometry, height, width]);

  const weight = React.useMemo(() => (sheet ? { bytes: estimateSvgBytes(sheet, params), label: formatSheetWeight(sheet, params) } : null), [params, sheet]);

  const density = globalThis.devicePixelRatio || 1;
  const backing = backingSize(width, height, settledZoom.current, renderScale, density);

  React.useLayoutEffect(() => {
    const canvas = outputRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !sheet) return;
    if (canvas.width !== backing.width) canvas.width = backing.width;
    if (canvas.height !== backing.height) canvas.height = backing.height;
    context.setTransform(backing.scale, 0, 0, backing.scale, 0, 0);
    context.clearRect(0, 0, width, height);
    paintSheet(context, sheet, params, 0, 0);
  }, [backing.height, backing.scale, backing.width, height, params, sheet, width]);

  if (frame.kind !== "ready") return null;
  return (
    <div className={styles.stage}>
      <canvas aria-label="Paper sheet" className={styles.output} data-toolcraft-product-output="" ref={outputRef} />
      {weight ? (
        <div aria-hidden="true" className={weight.bytes > HEAVY_SVG_BYTES ? `${styles.badge} ${styles.heavy}` : styles.badge}>
          {weight.label}
        </div>
      ) : null}
    </div>
  );
}
