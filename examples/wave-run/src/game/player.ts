import {
  DOUBLE_JUMP_VELOCITY_PX_PER_TICK,
  DROP_VELOCITY_PX_PER_TICK,
  GRAVITY_PX_PER_TICK2,
  JUMP_VELOCITY_PX_PER_TICK,
  MAX_JUMP_HEIGHT_PX,
  MIN_JUMP_HEIGHT_PX,
  PLAYER_X_PX,
  SPEED_DROP_COEFFICIENT,
} from './constants';
import { toWorld, type WorldBox } from './collision';
import { PLAYER_DUCK, PLAYER_DUCK_BOXES, PLAYER_RUN, PLAYER_RUN_BOXES } from './sprites';

export interface Player {
  y: number;
  prevY: number;
  vy: number;
  jumping: boolean;
  jumps: number;
  jumpBase: number;
  ducking: boolean;
  speedDrop: boolean;
  reachedMinHeight: boolean;
  releaseQueued: boolean;
  jumpHeld: boolean;
  duckHeld: boolean;
}

export function createPlayer(): Player {
  return {
    y: 0,
    prevY: 0,
    vy: 0,
    jumping: false,
    jumps: 0,
    jumpBase: 0,
    ducking: false,
    speedDrop: false,
    reachedMinHeight: false,
    releaseQueued: false,
    jumpHeld: false,
    duckHeld: false,
  };
}

export type JumpKind = 'jump' | 'double';

export function startJump(p: Player, speed: number): JumpKind | null {
  if (p.ducking) return null;
  if (!p.jumping) {
    p.jumping = true;
    p.jumps = 1;
    p.vy = JUMP_VELOCITY_PX_PER_TICK + speed / 10;
  } else if (p.jumps < 2) {
    p.jumps = 2;
    p.vy = DOUBLE_JUMP_VELOCITY_PX_PER_TICK + speed / 10;
    p.speedDrop = false;
  } else {
    return null;
  }
  p.jumpBase = p.y;
  p.reachedMinHeight = false;
  p.releaseQueued = false;
  return p.jumps === 1 ? 'jump' : 'double';
}

export function releaseJump(p: Player): void {
  if (!p.jumping) return;
  if (p.reachedMinHeight) endJump(p);
  else p.releaseQueued = true;
}

function endJump(p: Player): void {
  if (p.vy > DROP_VELOCITY_PX_PER_TICK) p.vy = DROP_VELOCITY_PX_PER_TICK;
}

export function pressDuck(p: Player): void {
  if (p.jumping) {
    if (!p.speedDrop) {
      p.speedDrop = true;
      p.vy = -1;
    }
  } else {
    p.ducking = true;
  }
}

export function releaseDuck(p: Player): void {
  p.ducking = false;
  p.speedDrop = false;
}

export function updatePlayer(p: Player): void {
  p.prevY = p.y;
  if (!p.jumping) return;

  p.y += p.speedDrop ? p.vy * SPEED_DROP_COEFFICIENT : p.vy;
  p.vy -= GRAVITY_PX_PER_TICK2;

  const rise = p.y - p.jumpBase;
  if (rise > MIN_JUMP_HEIGHT_PX || p.speedDrop) {
    p.reachedMinHeight = true;
    if (p.releaseQueued) endJump(p);
  }
  if (rise > MAX_JUMP_HEIGHT_PX || p.speedDrop) endJump(p);

  if (p.y <= 0) {
    p.y = 0;
    p.vy = 0;
    p.jumping = false;
    p.jumps = 0;
    p.jumpBase = 0;
    p.speedDrop = false;
    p.reachedMinHeight = false;
    p.releaseQueued = false;
    p.ducking = p.duckHeld;
  }
}

export function playerBoxes(p: Player): WorldBox[] {
  const ducking = p.ducking && !p.jumping;
  const sprite = ducking ? PLAYER_DUCK[0]! : PLAYER_RUN[0]!;
  const boxes = ducking ? PLAYER_DUCK_BOXES : PLAYER_RUN_BOXES;
  return boxes.map((b) => toWorld(b, PLAYER_X_PX, p.y, sprite.h));
}
