/** How long a run lasts. */
export const RUN_MS = 10_000;

export type Phase = 'ready' | 'running' | 'over';

export interface Run {
  readonly phase: Phase;
  readonly score: number;
  /** Time charged to the run. A pause holds it. */
  readonly elapsed: number;
}

export const start = (): Run => ({ phase: 'ready', score: 0, elapsed: 0 });

/** A press: the first one begins the run, the next ones score, and one after the end goes back to the start screen. */
export function press(run: Run): Run {
  if (run.phase === 'ready') return { phase: 'running', score: 0, elapsed: 0 };
  if (run.phase === 'running') return { ...run, score: run.score + 1 };
  return start();
}

/** The run `ms` later. Nothing moves unless it is running, and it ends at `RUN_MS` exactly. */
export function advance(run: Run, ms: number): Run {
  if (run.phase !== 'running') return run;
  const elapsed = Math.min(RUN_MS, run.elapsed + ms);
  return { ...run, elapsed, phase: elapsed >= RUN_MS ? 'over' : 'running' };
}

/** How much of the run is left, from 1 to 0. */
export const remaining = (run: Run): number => 1 - run.elapsed / RUN_MS;
