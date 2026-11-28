import type { ContractEntry } from './fake-host';

/**
 * The protocol contract every game page keeps, by name. A game speaks no protocol of its own, so it is held to the
 * one every page keeps:
 *
 * - `every-message-parses`: each message the page posts parses as one the app accepts, a notification or request of a method in the registry whose params its guard keeps, or a cancellation.
 */
export type ContractRule = 'every-message-parses';

export interface ContractViolation {
  rule: ContractRule;
  /** The entry in the log that broke it, or -1 for a log with no page message. */
  index: number;
  detail: string;
}

/** Every violation in a fake host's log, in order. Empty when the page kept the contract. */
export function checkGameContract(log: readonly ContractEntry[]): ContractViolation[] {
  const violations: ContractViolation[] = [];

  log.forEach((entry, index) => {
    if (entry.from === 'host') return;
    const { message } = entry;
    // A request is kept for any method, so the app can answer it: one whose params are null names a method the registry does not list, or params its guard refused.
    if (!message || ('params' in message && message.params === null)) {
      violations.push({ rule: 'every-message-parses', index, detail: `does not parse: ${entry.raw.slice(0, 120)}` });
    }
  });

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
