// The press interaction of a Copy button: Copy, then a check and "Copied" for a moment, then Copy again.
// A refused copy says "Couldn't copy" for a little longer. Pure: no DOM and no React, so it is tested with fake timers.
import type { PaperCopyKind } from "./paper-clipboard";

export type CopyPhase = "copied" | "failed" | "idle";

/** The same time the runtime's own Copy SVG button stays on "Copied". */
export const COPIED_MS = 1800;
export const COPY_FAILED_MS = 3200;

export type CopyView = Readonly<{ icon: "check" | "copy"; label: string; live: string }>;

const NAMES: Readonly<Record<PaperCopyKind, { idle: string; noun: string }>> = {
  code: { idle: "Copy code", noun: "Code" },
  edge: { idle: "Copy ripped edge", noun: "Ripped edge" },
  pattern: { idle: "Copy pattern", noun: "Pattern" },
};

/** What the button shows in each phase: its icon, its label, and a line for screen readers. */
export function copyView(kind: PaperCopyKind, phase: CopyPhase): CopyView {
  if (phase === "copied") return { icon: "check", label: "Copied", live: `${NAMES[kind].noun} copied to the clipboard.` };
  if (phase === "failed") return { icon: "copy", label: "Couldn't copy", live: "Could not copy. Allow clipboard access for this page and try again." };
  return { icon: "copy", label: NAMES[kind].idle, live: "" };
}

export type CopyFeedback = Readonly<{
  dispose: () => void;
  /** Runs the copy; shows Copied when it works and Couldn't copy when it is refused, then goes back to idle. */
  press: (copy: () => Promise<void>) => Promise<void>;
}>;

export function createCopyFeedback(onChange: (phase: CopyPhase) => void): CopyFeedback {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const show = (phase: CopyPhase, ms: number) => {
    if (disposed) return;
    clear();
    onChange(phase);
    timer = setTimeout(() => {
      timer = null;
      onChange("idle");
    }, ms);
  };
  return {
    dispose: () => {
      disposed = true;
      clear();
    },
    press: async (copy) => {
      try {
        await copy();
      } catch {
        show("failed", COPY_FAILED_MS);
        return;
      }
      show("copied", COPIED_MS);
    },
  };
}
