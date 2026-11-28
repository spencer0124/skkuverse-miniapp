import { findMethod } from '../protocol';
import type { ContractEntry } from './fake-host';

/**
 * The protocol contract every game page keeps, by name:
 *
 * - `every-message-parses`: each message parses as an `app.*` or `game.*` notification or `haptic.impact`.
 * - `first-message-ready`: the first message that is not an `app.*` one is `game.ready`.
 * - `no-start-before-init`: no `game.start` before the host sent `game.init`.
 * - `start-before-over`: every `game.over` belongs to a run that `game.start` began.
 * - `one-over-per-run`: at most one `game.over` per run.
 */
export type ContractRule =
  | 'every-message-parses'
  | 'first-message-ready'
  | 'no-start-before-init'
  | 'start-before-over'
  | 'one-over-per-run';

export interface ContractViolation {
  rule: ContractRule;
  /** The entry in the log that broke it, or -1 for a log with no page message. */
  index: number;
  detail: string;
}

/** Whether a game page may send `method`: one every page sends, a game method, or a haptic tap, the one capability every game declares. */
function isGameMethod(method: string): boolean {
  const grant = findMethod(method)?.grant;
  return grant === 'every-page' || grant === 'game' || grant === 'haptic';
}

/** Every violation in a fake host's log, in order. Empty when the page kept the contract. */
export function checkGameContract(log: readonly ContractEntry[]): ContractViolation[] {
  const violations: ContractViolation[] = [];
  let initSent = false;
  let sawGame = false;
  let inRun = false;
  let oversThisRun = 0;

  log.forEach((entry, index) => {
    if (entry.from === 'host') {
      if (entry.event === 'game.init') initSent = true;
      // A reset ends the run with nothing started; a restart's run begins at the page's game.start.
      if (entry.event === 'game.reset') inRun = false;
      return;
    }

    const { message } = entry;
    if (!message || 'cancel' in message || message.id !== undefined || !isGameMethod(message.method)) {
      violations.push({ rule: 'every-message-parses', index, detail: `not a game notification: ${entry.raw.slice(0, 120)}` });
      return;
    }
    if (!sawGame && !message.method.startsWith('app.')) {
      sawGame = true;
      if (message.method !== 'game.ready') {
        violations.push({ rule: 'first-message-ready', index, detail: `the first message is ${message.method}` });
      }
    }

    if (message.method === 'game.start') {
      if (!initSent) violations.push({ rule: 'no-start-before-init', index, detail: 'game.start before game.init' });
      inRun = true;
      oversThisRun = 0;
    } else if (message.method === 'game.over') {
      if (!inRun) {
        violations.push({ rule: 'start-before-over', index, detail: 'game.over with no run started' });
      } else if (oversThisRun > 0) {
        violations.push({ rule: 'one-over-per-run', index, detail: `game.over number ${oversThisRun + 1} in one run` });
      }
      oversThisRun += 1;
    }
  });

  if (!sawGame) violations.push({ rule: 'first-message-ready', index: -1, detail: 'the page sent no game message' });
  return violations;
}

/** Thrown by `assertGameContract`, naming every rule the page broke. */
export class GameContractError extends Error {
  readonly violations: readonly ContractViolation[];
  constructor(violations: readonly ContractViolation[]) {
    super(
      `game contract broken:\n${violations.map((v) => `  ${v.rule} (entry ${v.index}): ${v.detail}`).join('\n')}`,
    );
    this.name = 'GameContractError';
    this.violations = violations;
  }
}

/** Throws a `GameContractError` unless the log keeps the contract. */
export function assertGameContract(log: readonly ContractEntry[]): void {
  const violations = checkGameContract(log);
  if (violations.length > 0) throw new GameContractError(violations);
}
