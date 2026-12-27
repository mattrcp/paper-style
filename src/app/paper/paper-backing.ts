// How many backing pixels the preview canvas needs: enough to stay sharp at the current zoom, never more than a browser allows.
export const MAX_BACKING_SIDE = 4096;

const positive = (value: number, fallback: number): number => (Number.isFinite(value) && value > 0 ? value : fallback);

export type Backing = Readonly<{ height: number; scale: number; width: number }>;

/** `zoom` is the percent shown in the toolbar; `renderScale` is the panel's Resolution scale; `density` is the screen's pixel ratio. */
export function backingSize(width: number, height: number, zoom: number, renderScale: number, density: number): Backing {
  if (!(width > 0) || !(height > 0)) return { height: 1, scale: 1, width: 1 };
  const wanted = (positive(zoom, 100) / 100) * positive(renderScale, 1) * positive(density, 1);
  const scale = Math.min(wanted, MAX_BACKING_SIDE / Math.max(width, height));
  return { height: Math.max(1, Math.round(height * scale)), scale, width: Math.max(1, Math.round(width * scale)) };
}
