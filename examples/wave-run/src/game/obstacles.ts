import { nextRandom, randomInt } from '../kit/rng';
import {
  GAP_COEFFICIENT,
  MAX_GAP_COEFFICIENT,
  MAX_OBSTACLE_DUPLICATION,
  MAX_OBSTACLE_LENGTH,
  VIEW_WIDTH_PX,
} from './constants';
import { toWorld, type WorldBox } from './collision';
import {
  BIG_WAVE,
  BUS,
  BUS_BOXES,
  PLAYER_DUCK,
  PLAYER_DUCK_BOXES,
  PLAYER_RUN,
  PLAYER_RUN_BOXES,
  RIPPLE,
  WAVE_FRAMES,
  type Sprite,
  type SpriteBox,
  type WaveArt,
} from './sprites';

export type ObstacleKind = 'ripple' | 'wave' | 'bus';

interface ObstacleType {
  kind: ObstacleKind;
  multipleSpeed: number;
  minSpeed: number;
  minGap: number;
}

const topOf = (boxes: readonly SpriteBox[], h: number) => Math.max(...boxes.map((b) => h - b.y));

const STAND_TOP = topOf(PLAYER_RUN_BOXES, PLAYER_RUN[0]!.h);
const DUCK_TOP = topOf(PLAYER_DUCK_BOXES, PLAYER_DUCK[0]!.h);
const BUS_UNDER = Math.min(...BUS_BOXES.map((b) => BUS[0]!.h - b.y - b.h));

const BUS_CLEARANCE = 2;

export const BUS_ALTITUDE = {
  jumpOver: 0,
  duckUnder: DUCK_TOP - BUS_UNDER + BUS_CLEARANCE,
  runUnder: STAND_TOP - BUS_UNDER + BUS_CLEARANCE,
} as const;
const BUS_ALTITUDES = Object.values(BUS_ALTITUDE);
const BUS_DRIFT = 0.8;
const BUS_FLAP_TICKS = 10;
const WAVE_FRAME_TICKS = 6;

export const OBSTACLE_TYPES: readonly ObstacleType[] = [
  { kind: 'ripple', multipleSpeed: 4, minSpeed: 0, minGap: 120 },
  { kind: 'wave', multipleSpeed: 7, minSpeed: 0, minGap: 120 },
  { kind: 'bus', multipleSpeed: 999, minSpeed: 8.5, minGap: 150 },
];

const WAVES: Record<'ripple' | 'wave', WaveArt> = { ripple: RIPPLE, wave: BIG_WAVE };

export function spriteOf(kind: ObstacleKind, size: number, frame = 0): Sprite {
  return kind === 'bus' ? BUS[frame % 2]! : WAVES[kind].sprites[size - 1]![frame]!;
}

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  prevX: number;
  alt: number;
  size: number;
  w: number;
  h: number;
  gap: number;
  speedOffset: number;
  born: number;
}

interface Spawner {
  rng: number;
  obstacles: Obstacle[];
  history: ObstacleKind[];
  tick: number;
}

function repeatsTooOften(history: readonly ObstacleKind[], kind: ObstacleKind): boolean {
  const recent = history.slice(-MAX_OBSTACLE_DUPLICATION);
  return recent.length === MAX_OBSTACLE_DUPLICATION && recent.every((k) => k === kind);
}

export function gapFor(type: ObstacleType, width: number, speed: number, rng: { rng: number }): number {
  const minGap = Math.round(width * speed + type.minGap * GAP_COEFFICIENT);
  const maxGap = Math.round(minGap * MAX_GAP_COEFFICIENT);
  return randomInt(rng, minGap, maxGap);
}

export function spawnObstacle(s: Spawner, speed: number): Obstacle {
  const pool = OBSTACLE_TYPES.filter((t) => t.minSpeed <= speed && !repeatsTooOften(s.history, t.kind));
  const type = pool[Math.floor(nextRandom(s) * pool.length)];
  if (!type) throw new Error(`no obstacle type may spawn at speed ${speed}`);

  const size = speed > type.multipleSpeed ? randomInt(s, 1, MAX_OBSTACLE_LENGTH) : 1;
  const { w, h } = spriteOf(type.kind, size);
  const bus = type.kind === 'bus';
  const alt = bus ? BUS_ALTITUDES[Math.floor(nextRandom(s) * BUS_ALTITUDES.length)]! : 0;
  const speedOffset = bus ? (nextRandom(s) > 0.5 ? BUS_DRIFT : -BUS_DRIFT) : 0;

  const obstacle: Obstacle = {
    kind: type.kind,
    x: VIEW_WIDTH_PX,
    prevX: VIEW_WIDTH_PX,
    alt,
    size,
    w,
    h,
    gap: gapFor(type, w, speed, s),
    speedOffset,
    born: s.tick,
  };
  s.obstacles.push(obstacle);
  s.history.push(type.kind);
  if (s.history.length > MAX_OBSTACLE_DUPLICATION) s.history.shift();
  return obstacle;
}

export function updateObstacles(s: Spawner, speed: number, spawning: boolean): void {
  for (const o of s.obstacles) {
    o.prevX = o.x;
    o.x -= speed + o.speedOffset;
  }
  while (s.obstacles.length > 0 && s.obstacles[0]!.x + s.obstacles[0]!.w < 0) s.obstacles.shift();

  if (!spawning) return;
  const last = s.obstacles[s.obstacles.length - 1];
  if (!last || last.x + last.w + last.gap < VIEW_WIDTH_PX) spawnObstacle(s, speed);
}

export function animFrame(o: Obstacle, tick: number): number {
  return o.kind === 'bus'
    ? Math.floor((tick - o.born) / BUS_FLAP_TICKS) % 2
    : Math.floor((tick - o.born) / WAVE_FRAME_TICKS) % WAVE_FRAMES;
}

export function crestsOf(o: Obstacle): readonly { x: number; y: number }[] {
  return o.kind === 'bus' ? [] : WAVES[o.kind].crests[o.size - 1]!;
}

export function obstacleBoxes(o: Obstacle): WorldBox[] {
  const boxes: readonly SpriteBox[] = o.kind === 'bus' ? BUS_BOXES : WAVES[o.kind].boxes[o.size - 1]!;
  return boxes.map((b) => toWorld(b, o.x, o.alt, o.h));
}
