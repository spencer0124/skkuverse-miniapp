import { describe, expect, it } from 'vitest';
import { anyOverlap } from './collision';
import { MAX_SPEED_PX_PER_TICK, PLAYER_X_PX, START_SPEED_PX_PER_TICK } from './constants';
import { BUS_ALTITUDE, OBSTACLE_TYPES, obstacleBoxes, spawnObstacle, spriteOf, type Obstacle, type ObstacleKind } from './obstacles';
import { createPlayer, playerBoxes, type Player } from './player';

const spawnerWith = (history: ObstacleKind[]) => ({ rng: 1, obstacles: [], history, tick: 0 });

describe('spawnObstacle', () => {
  it('finds a type to spawn at every speed of a run, whatever it spawned last', () => {
    const histories = OBSTACLE_TYPES.map((t) => [t.kind, t.kind]);
    for (let speed = START_SPEED_PX_PER_TICK; speed <= MAX_SPEED_PX_PER_TICK; speed += 0.25) {
      for (const history of [[], ...histories]) {
        expect(() => spawnObstacle(spawnerWith(history), speed)).not.toThrow();
      }
    }
  });

  it('says so when no type may spawn at the speed', () => {
    expect(() => spawnObstacle(spawnerWith([]), -1)).toThrow('no obstacle type may spawn at speed -1');
  });
});

describe('BUS_ALTITUDE', () => {
  const busAt = (alt: number): Obstacle => {
    const { w, h } = spriteOf('bus', 1);
    return { kind: 'bus', x: PLAYER_X_PX, prevX: PLAYER_X_PX, alt, size: 1, w, h, gap: 0, speedOffset: 0, born: 0 };
  };
  const hits = (alt: number, player: Partial<Player>) =>
    anyOverlap(playerBoxes({ ...createPlayer(), ...player }), obstacleBoxes(busAt(alt)));
  const standing = {};
  const ducking = { ducking: true };
  const jumping = { jumping: true, y: 10 };

  it('has the bus fly low, where only a jump clears it', () => {
    expect(hits(BUS_ALTITUDE.jumpOver, standing)).toBe(true);
    expect(hits(BUS_ALTITUDE.jumpOver, ducking)).toBe(true);
    expect(hits(BUS_ALTITUDE.jumpOver, { jumping: true, y: 60 })).toBe(false);
  });

  it('has the bus fly at the height a ducking runner passes under and a standing one hits', () => {
    expect(hits(BUS_ALTITUDE.duckUnder, ducking)).toBe(false);
    expect(hits(BUS_ALTITUDE.duckUnder, standing)).toBe(true);
  });

  it('has the bus fly over a standing runner, and into a runner who jumps', () => {
    expect(hits(BUS_ALTITUDE.runUnder, standing)).toBe(false);
    expect(hits(BUS_ALTITUDE.runUnder, ducking)).toBe(false);
    expect(hits(BUS_ALTITUDE.runUnder, jumping)).toBe(true);
  });
});
