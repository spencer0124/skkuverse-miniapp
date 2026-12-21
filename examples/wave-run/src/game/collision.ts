import type { SpriteBox } from './sprites';

export interface WorldBox {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export function toWorld(box: SpriteBox, spriteX: number, spriteBottom: number, spriteH: number): WorldBox {
  const bottom = spriteBottom + (spriteH - box.y - box.h);
  return { left: spriteX + box.x, right: spriteX + box.x + box.w, bottom, top: bottom + box.h };
}

export function overlaps(a: WorldBox, b: WorldBox): boolean {
  return a.left < b.right && b.left < a.right && a.bottom < b.top && b.bottom < a.top;
}

export function anyOverlap(as: readonly WorldBox[], bs: readonly WorldBox[]): boolean {
  for (const a of as) for (const b of bs) if (overlaps(a, b)) return true;
  return false;
}
