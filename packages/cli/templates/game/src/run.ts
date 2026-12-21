export const RUN_MS = 10_000;

export type Phase = 'ready' | 'running' | 'paused' | 'over';

export interface Run {
  readonly phase: Phase;
  readonly score: number;
  readonly elapsed: number;
}

export const start = (): Run => ({ phase: 'ready', score: 0, elapsed: 0 });

export const begin = (): Run => ({ phase: 'running', score: 0, elapsed: 0 });

export const press = (run: Run): Run => (run.phase === 'running' ? { ...run, score: run.score + 1 } : run);

export const pause = (run: Run): Run => (run.phase === 'running' ? { ...run, phase: 'paused' } : run);

export const resume = (run: Run): Run => (run.phase === 'paused' ? { ...run, phase: 'running' } : run);

export function advance(run: Run, ms: number): Run {
  if (run.phase !== 'running') return run;
  const elapsed = Math.min(RUN_MS, run.elapsed + ms);
  return { ...run, elapsed, phase: elapsed >= RUN_MS ? 'over' : 'running' };
}

export const remaining = (run: Run): number => 1 - run.elapsed / RUN_MS;
