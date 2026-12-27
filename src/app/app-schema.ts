import { defineToolcraft, imageExportModule, svgExportModule } from "@/toolcraft/runtime";

import appDefaults from "./app-defaults.json" with { type: "json" };
import { appIdentity } from "./app-identity";
import { paperControlSections } from "./paper/paper-schema-sections";
import { PAPER_CANVAS } from "./paper/paper-values";

export const appSchema = defineToolcraft({
  defaults: appDefaults,
  base: {
    canvas: {
      draggable: true,
      enabled: true,
      renderScale: true,
      size: { height: PAPER_CANVAS.height, unit: "px", width: PAPER_CANVAS.width },
      sizing: { mode: "editable-output" },
      upload: false,
    },
    identity: appIdentity,
    panels: {
      controls: {
        sections: paperControlSections,
        title: "Controls",
      },
    },
    toolbar: {
      history: true,
      radar: true,
      zoom: true,
    },
  },
  modules: [imageExportModule(), svgExportModule()],
});
