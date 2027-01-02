// The Copy buttons in the panel. Toolcraft's own Actions button cannot show a result, so this renders the same public
// Actions button and swaps its icon and label to a check and "Copied" after a copy (the way the runtime's Copy SVG does).
import * as React from "react";

import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { Actions } from "@/toolcraft/ui";

import { PAPER_COPY_KIND_BY_TARGET, writePaperCopy } from "./paper-clipboard";
import { copyView, createCopyFeedback, type CopyFeedback, type CopyPhase } from "./paper-copy-feedback";

export function PaperCopyControl({ control, name, state }: ToolcraftCustomControlRendererProps): React.JSX.Element | null {
  const kind = PAPER_COPY_KIND_BY_TARGET[control.target];
  const [phase, setPhase] = React.useState<CopyPhase>("idle");
  const feedback = React.useRef<CopyFeedback | null>(null);
  const latest = React.useRef(state);

  React.useEffect(() => {
    latest.current = state;
  });
  React.useEffect(() => {
    const created = createCopyFeedback(setPhase);
    feedback.current = created;
    return () => {
      created.dispose();
      feedback.current = null;
    };
  }, []);

  if (!kind) return null;
  const view = copyView(kind, phase);
  return (
    <div title={typeof control.description === "string" ? control.description : undefined}>
      <Actions
        actions={[{ icon: view.icon, label: view.label, value: kind }]}
        name={name}
        onAction={() => {
          void feedback.current?.press(() => writePaperCopy(kind, latest.current));
        }}
        showLabel={false}
      />
      <span aria-live="polite" className="sr-only" role="status">
        {view.live}
      </span>
    </div>
  );
}
