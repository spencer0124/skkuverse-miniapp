import {
  ACCELERATION_PX_PER_TICK2,
  CLEAR_TICKS,
  MAX_SPEED_PX_PER_TICK,
  MILESTONE_POINTS,
  NIGHT_EVERY_POINTS,
  NIGHT_FADE_TICKS,
  POINTS_PER_PX,
  START_SPEED_PX_PER_TICK,
} from './constants';
import { anyOverlap } from './collision';
import { obstacleBoxes, updateObstacles, type Obstacle, type ObstacleKind } from './obstacles';
import {
  createPlayer,
  playerBoxes,
  pressDuck,
  releaseDuck,
  releaseJump,
  startJump,
  updatePlayer,
  type Player,
} from './player';

export type Input = 'jump' | 'jumpEnd' | 'duck' | 'duckEnd';

export type GameEvent =
  | { type: 'jump'; double: boolean }
  | { type: 'dive' }
  | { type: 'land'; hard: boolean }
  | { type: 'milestone'; at: number }
  | { type: 'crash'; into: ObstacleKind };

export type Status = 'ready' | 'running' | 'crashed';

export interface GameState {
  seed: number;
  rng: number;
  status: Status;
  tick: number;
  speed: number;
  distance: number;
  prevDistance: number;
  progress: number;
  player: Player;
  obstacles: Obstacle[];
  history: ObstacleKind[];
  hit: ObstacleKind | null;
  graceUntil: number;
  night: number;
  events: GameEvent[];
}

export function createGame(seed: number): GameState {
  return {
    seed,
    rng: seed,
    status: 'ready',
    tick: 0,
    speed: START_SPEED_PX_PER_TICK,
    distance: 0,
    prevDistance: 0,
    progress: 0,
    player: createPlayer(),
    obstacles: [],
    history: [],
    hit: null,
    graceUntil: CLEAR_TICKS,
    night: 0,
    events: [],
  };
}

export function beginRun(s: GameState): void {
  if (s.status === 'ready') s.status = 'running';
}

function applyInput(s: GameState, input: Input): void {
  const p = s.player;
  switch (input) {
    case 'jump': {
      p.jumpHeld = true;
      const kind = startJump(p, s.speed);
      if (kind) s.events.push({ type: 'jump', double: kind === 'double' });
      break;
    }
    case 'jumpEnd':
      p.jumpHeld = false;
      releaseJump(p);
      break;
    case 'duck': {
      p.duckHeld = true;
      const diving = p.speedDrop;
      pressDuck(p);
      if (p.speedDrop && !diving) s.events.push({ type: 'dive' });
      break;
    }
    case 'duckEnd':
      p.duckHeld = false;
      releaseDuck(p);
      break;
  }
}

export function step(s: GameState, inputs: readonly Input[] = []): void {
  s.events = [];
  if (s.status !== 'running') return;

  for (const input of inputs) {
    applyInput(s, input);
  }

  const airborne = s.player.jumping;
  const diving = s.player.speedDrop;
  updatePlayer(s.player);
  if (airborne && !s.player.jumping) s.events.push({ type: 'land', hard: diving });
  updateObstacles(s, s.speed, s.tick >= s.graceUntil);

  const mine = playerBoxes(s.player);
  for (const o of s.obstacles) {
    if (anyOverlap(mine, obstacleBoxes(o))) {
      s.status = 'crashed';
      s.hit = o.kind;
      s.events.push({ type: 'crash', into: o.kind });
      return;
    }
  }

  s.prevDistance = s.distance;
  s.distance += s.speed;
  const progress = Math.floor(s.distance * POINTS_PER_PX);
  if (Math.floor(progress / MILESTONE_POINTS) > Math.floor(s.progress / MILESTONE_POINTS)) {
    s.events.push({ type: 'milestone', at: Math.floor(progress / MILESTONE_POINTS) * MILESTONE_POINTS });
  }
  s.progress = progress;
  if (s.speed < MAX_SPEED_PX_PER_TICK) s.speed = Math.min(MAX_SPEED_PX_PER_TICK, s.speed + ACCELERATION_PX_PER_TICK2);

  const nightTarget = Math.floor(s.progress / NIGHT_EVERY_POINTS) % 2;
  const fade = 1 / NIGHT_FADE_TICKS;
  s.night = nightTarget > s.night ? Math.min(1, s.night + fade) : Math.max(0, s.night - fade);

  s.tick++;
}

export interface GameResult {
  ticks: number;
  hit: ObstacleKind | null;
}

export function resultOf(s: GameState): GameResult {
  return { ticks: s.tick, hit: s.hit };
}
