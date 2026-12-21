import type { Sprite } from '../sprites';
import type { Palette } from './palette';

export function bake(sprite: Sprite, palette: Palette): HTMLCanvasElement {
  const rows = sprite.rows;
  const canvas = document.createElement('canvas');
  canvas.width = rows[0]!.length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d')!;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]!];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return canvas;
}
