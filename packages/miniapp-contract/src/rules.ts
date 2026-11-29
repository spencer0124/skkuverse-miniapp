import type { Presentation } from '@skkuverse/miniapp/manifest';

/** The spec heading each rule the runner enforces is defined under. */
export const CONTRACT_RULES = {
  N1: 'page',
  N2: 'page',
  N3: 'page',
  N4: 'backend',
  N6: 'page',
  P1: 'page',
  P2: 'page',
} as const;

export type ContractRule = keyof typeof CONTRACT_RULES;

/** Which presentation each rule is held against, as the spec's For column says. */
export const CONTRACT_APPLIES = {
  N1: 'shell',
  N2: 'shell',
  N3: 'shell',
  N4: 'both',
  N6: 'game',
  P1: 'both',
  P2: 'game',
} as const satisfies Record<ContractRule, Presentation | 'both'>;

export interface Finding {
  rule: ContractRule;
  level: 'error' | 'warn';
  message: string;
}

const SPEC_FILE = 'docs/reference/miniapp-spec.md';

/** One finding as `--json` prints it: the shape `check --json` prints. */
export interface JsonFinding {
  /** The package the finding is about. */
  id: string;
  rule: ContractRule;
  level: Finding['level'];
  message: string;
  /** The spec heading that defines the rule: the spec's path in this repository, then an anchor. */
  spec: string;
}

export function toJson(id: string, { rule, level, message }: Finding): JsonFinding {
  return { id, rule, level, message, spec: `${SPEC_FILE}#${CONTRACT_RULES[rule]}` };
}
