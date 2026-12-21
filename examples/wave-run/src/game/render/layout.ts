import { VIEW_HEIGHT_PX, VIEW_WIDTH_PX } from '../constants';

export interface Layout {
  w: number;
  h: number;
  dpr: number;
  scale: number;
  groundY: number;
  worldLeft: number;
  pixel: number;
}

export const GROUND_RATIO = 0.58;

export function computeLayout(w: number, h: number, dpr: number): Layout {
  const groundY = Math.round(h * GROUND_RATIO);
  const scale = Math.min(w / VIEW_WIDTH_PX, groundY / (VIEW_HEIGHT_PX * 2));
  return {
    w,
    h,
    dpr,
    scale,
    groundY,
    worldLeft: Math.round((w - VIEW_WIDTH_PX * scale) / 2),
    pixel: Math.max(2, Math.round(2 * scale)),
  };
}

export function snap(v: number, dpr: number): number {
  return Math.round(v * dpr) / dpr;
}
