export interface RandomHolder {
  rng: number;
}

const MULBERRY32_INCREMENT = 0x6d2b79f5;

export function nextRandom(holder: RandomHolder): number {
  let t = (holder.rng = (holder.rng + MULBERRY32_INCREMENT) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(holder: RandomHolder, min: number, max: number): number {
  return Math.floor(nextRandom(holder) * (max - min + 1)) + min;
}

export function newSeed(): number {
  return (Math.random() * 0x100000000) >>> 0;
}
