import { composeToolcraftApp } from "@/toolcraft/runtime/react";

import { appSchema } from "./app-schema";
import { handlePaperAction } from "./paper/paper-actions";
import { PaperCanvas } from "./paper/paper-canvas";
import { paperRasterFrameRenderer, paperVectorFrameRenderer } from "./paper/paper-export";

export const appComposition = composeToolcraftApp(appSchema, {
  actions: { onPanelAction: handlePaperAction },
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
