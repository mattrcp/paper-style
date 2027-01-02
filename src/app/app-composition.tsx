import { composeToolcraftApp } from "@/toolcraft/runtime/react";

import { appSchema } from "./app-schema";
import { handlePaperAction } from "./paper/paper-actions";
import { PaperCanvas } from "./paper/paper-canvas";
import { PaperCopyControl } from "./paper/paper-copy-control";
import { paperRasterFrameRenderer, paperVectorFrameRenderer } from "./paper/paper-export";
import { PAPER_COPY_CONTROL } from "./paper/paper-schema-sections";

export const appComposition = composeToolcraftApp(appSchema, {
  actions: { onPanelAction: handlePaperAction },
  controls: { renderers: { [PAPER_COPY_CONTROL]: PaperCopyControl } },
  scene: {
    canvasContent: <PaperCanvas />,
    rasterFrameRenderer: paperRasterFrameRenderer,
    renderDefaultCanvasMedia: false,
    sceneBoundsProvider: ({ state }) => [
      { height: state.canvas.size.height, width: state.canvas.size.width, x: -state.canvas.size.width / 2, y: -state.canvas.size.height / 2 },
    ],
    vectorFrameRenderer: paperVectorFrameRenderer,
  },
});
