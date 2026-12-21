export function backendCouplingProblem(kind: string, capabilities: readonly unknown[]): 'undeclared' | 'unneeded' | undefined {
  const declared = capabilities.includes('backend');
  if (kind === 'firebase') return declared ? undefined : 'undeclared';
  return declared ? 'unneeded' : undefined;
}
