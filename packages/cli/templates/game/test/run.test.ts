import { expect, it } from 'vitest';
import { advance, press, RUN_MS, start } from '../src/run';

it('begins on the first press, scores the next ones, and ends when time is up', () => {
  let run = press(start());
  expect(run.phase).toBe('running');
  run = press(press(run));
  expect(run.score).toBe(2);
  run = advance(run, RUN_MS + 500);
  expect(run).toMatchObject({ phase: 'over', score: 2, elapsed: RUN_MS });
});

it('holds the clock and the score outside a run', () => {
  expect(advance(start(), 1000)).toEqual(start());
  const over = advance(press(start()), RUN_MS);
  expect(press(over)).toEqual(start());
});
