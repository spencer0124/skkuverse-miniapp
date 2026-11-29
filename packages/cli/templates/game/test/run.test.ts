import { expect, it } from 'vitest';
import { advance, begin, pause, press, resume, RUN_MS, start } from '../src/run';

it('scores each press during a run, and ends when time is up', () => {
  let run = press(press(begin()));
  expect(run.score).toBe(2);
  run = advance(run, RUN_MS + 500);
  expect(run).toMatchObject({ phase: 'over', score: 2, elapsed: RUN_MS });
});

it('holds the clock and the score outside a run', () => {
  expect(advance(start(), 1000)).toEqual(start());
  expect(press(start())).toEqual(start());
  const over = advance(begin(), RUN_MS);
  expect(press(over)).toEqual(over);
  expect(advance(over, 1000)).toEqual(over);
});

it('holds the clock and the score while paused, and goes on from where it stopped', () => {
  const paused = pause(advance(press(begin()), 3000));
  expect(paused.phase).toBe('paused');
  expect(advance(press(paused), 5000)).toEqual(paused);
  expect(resume(paused)).toMatchObject({ phase: 'running', score: 1, elapsed: 3000 });
});

it('pauses only a running run and resumes only a paused one', () => {
  expect(pause(start())).toEqual(start());
  expect(resume(begin())).toEqual(begin());
});
