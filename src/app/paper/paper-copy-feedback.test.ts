import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COPIED_MS, COPY_FAILED_MS, copyView, createCopyFeedback, type CopyPhase } from "./paper-copy-feedback";

describe("copyView", () => {
  it.each([
    ["pattern", "Copy pattern"],
    ["edge", "Copy ripped edge"],
    ["code", "Copy code"],
  ] as const)("shows %s as a Copy button with the copy icon until it is pressed", (kind, label) => {
    expect(copyView(kind, "idle")).toMatchObject({ icon: "copy", label });
  });

  it.each(["pattern", "edge", "code"] as const)("flips %s to a check and the word Copied once it has copied", (kind) => {
    expect(copyView(kind, "copied")).toMatchObject({ icon: "check", label: "Copied" });
  });

  it.each(["pattern", "edge", "code"] as const)("says %s could not copy, and why, when the clipboard refuses", (kind) => {
    const view = copyView(kind, "failed");
    expect(view.label).toBe("Couldn't copy");
    expect(view.icon).toBe("copy");
    expect(view.live).toMatch(/clipboard/i);
  });

  it("gives a screen-reader line that names what was copied", () => {
    expect(copyView("pattern", "copied").live).toBe("Pattern copied to the clipboard.");
    expect(copyView("edge", "copied").live).toBe("Ripped edge copied to the clipboard.");
    expect(copyView("code", "copied").live).toBe("Code copied to the clipboard.");
    expect(copyView("pattern", "idle").live).toBe("");
  });
});

describe("createCopyFeedback", () => {
  const phases: CopyPhase[] = [];
  const make = () => createCopyFeedback((phase) => phases.push(phase));

  beforeEach(() => {
    phases.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("goes to copied when the copy works, and back to idle after a moment", async () => {
    const feedback = make();
    await feedback.press(async () => undefined);
    expect(phases).toEqual(["copied"]);
    vi.advanceTimersByTime(COPIED_MS - 1);
    expect(phases).toEqual(["copied"]);
    vi.advanceTimersByTime(1);
    expect(phases).toEqual(["copied", "idle"]);
  });

  it("stays on copied until the copy has really finished", async () => {
    const feedback = make();
    let finish: () => void = () => undefined;
    const pending = feedback.press(() => new Promise<void>((resolve) => { finish = resolve; }));
    expect(phases).toEqual([]);
    finish();
    await pending;
    expect(phases).toEqual(["copied"]);
  });

  it("goes to failed when the copy is refused, and back to idle after a longer moment", async () => {
    const feedback = make();
    await feedback.press(async () => { throw new Error("denied"); });
    expect(phases).toEqual(["failed"]);
    vi.advanceTimersByTime(COPY_FAILED_MS);
    expect(phases).toEqual(["failed", "idle"]);
    expect(COPY_FAILED_MS).toBeGreaterThan(COPIED_MS);
  });

  it("restarts the wait when it is pressed again while it still says Copied", async () => {
    const feedback = make();
    await feedback.press(async () => undefined);
    vi.advanceTimersByTime(COPIED_MS - 200);
    await feedback.press(async () => undefined);
    vi.advanceTimersByTime(COPIED_MS - 1);
    expect(phases.at(-1)).toBe("copied");
    vi.advanceTimersByTime(1);
    expect(phases.at(-1)).toBe("idle");
    expect(phases.filter((p) => p === "idle")).toHaveLength(1);
  });

  it("clears an old Copied the moment a new press starts failing", async () => {
    const feedback = make();
    await feedback.press(async () => undefined);
    await feedback.press(async () => { throw new Error("denied"); });
    expect(phases).toEqual(["copied", "failed"]);
    vi.advanceTimersByTime(COPIED_MS);
    expect(phases.at(-1)).toBe("failed");
  });

  it("does nothing after dispose, so an unmounted button never updates", async () => {
    const feedback = make();
    await feedback.press(async () => undefined);
    feedback.dispose();
    vi.advanceTimersByTime(COPIED_MS * 2);
    expect(phases).toEqual(["copied"]);
    let finish: () => void = () => undefined;
    const late = feedback.press(() => new Promise<void>((resolve) => { finish = resolve; }));
    finish();
    await late;
    expect(phases).toEqual(["copied"]);
  });
});
