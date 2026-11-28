/** How long a run lasts. */
export const RUN_MS = 10_000;

export type Phase = 'ready' | 'running' | 'paused' | 'over';

export interface Run {
  readonly phase: Phase;
  readonly score: number;
  /** Time charged to the run. Only a running run is charged, so a pause holds it. */
  readonly elapsed: number;
}

/** Before the first run, with the start screen up. */
export const start = (): Run => ({ phase: 'ready', score: 0, elapsed: 0 });

/** A new run, from the start screen's button or the result screen's. */
export const begin = (): Run => ({ phase: 'running', score: 0, elapsed: 0 });

/** A press scores during a run and does nothing outside one. */
export const press = (run: Run): Run => (run.phase === 'running' ? { ...run, score: run.score + 1 } : run);

/** The run stops where it is: the page was hidden, or the player went back. */
export const pause = (run: Run): Run => (run.phase === 'running' ? { ...run, phase: 'paused' } : run);

/** A paused run goes on from where it stopped. */
export const resume = (run: Run): Run => (run.phase === 'paused' ? { ...run, phase: 'running' } : run);

/** The run `ms` later. Nothing moves unless it is running, and it ends at `RUN_MS` exactly. */
export function advance(run: Run, ms: number): Run {
  if (run.phase !== 'running') return run;
  const elapsed = Math.min(RUN_MS, run.elapsed + ms);
  return { ...run, elapsed, phase: elapsed >= RUN_MS ? 'over' : 'running' };
}

/** How much of the run is left, from 1 to 0. */
export const remaining = (run: Run): number => 1 - run.elapsed / RUN_MS;
