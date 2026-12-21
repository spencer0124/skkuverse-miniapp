import { describe, expect, it } from 'vitest';
import { MAX_SPEED_PX_PER_TICK, START_SPEED_PX_PER_TICK } from './constants';
import { OBSTACLE_TYPES, spawnObstacle, type ObstacleKind } from './obstacles';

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
