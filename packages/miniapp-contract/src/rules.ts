import type { Presentation } from '@skkuverse/miniapp/manifest';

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

export interface JsonFinding {
  id: string;
  rule: ContractRule;
  level: Finding['level'];
  message: string;
  spec: string;
}

export function toJson(id: string, { rule, level, message }: Finding): JsonFinding {
  return { id, rule, level, message, spec: `${SPEC_FILE}#${CONTRACT_RULES[rule]}` };
}
