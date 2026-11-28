/**
 * What a page may ask the host for. The host grants a capability only when the
 * registry's copy of the manifest declares it, so a page cannot grant itself
 * one. The game lifecycle is not here: `presentation: "game"` implies it.
 */
export const CAPABILITIES = [
  'haptic',
  'link',
  'map',
  'miniapp',
  'share',
  'analytics',
  'shell',
  'backend',
  'ads.rewarded',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** How the host hosts a page: in the app's shell, or on the game screen. */
export type Presentation = 'shell' | 'game';

/**
 * What the host says about one capability.
 * - `granted`: the manifest declares it and this host serves it.
 * - `not_declared`: the manifest does not declare it.
 * - `unsupported`: the manifest declares it and this host cannot serve it.
 */
export type CapabilityState = 'granted' | 'not_declared' | 'unsupported';

/**
 * The state of every capability, from what the manifest declares and what this
 * host supports. `not_declared` wins when both apply: the page asked for
 * nothing, so it is not told what the host lacks.
 */
export function resolveCapabilities(
  declared: readonly Capability[],
  supported: readonly Capability[],
): Readonly<Record<Capability, CapabilityState>> {
  const states = {} as Record<Capability, CapabilityState>;
  for (const capability of CAPABILITIES) {
    if (!declared.includes(capability)) states[capability] = 'not_declared';
    else states[capability] = supported.includes(capability) ? 'granted' : 'unsupported';
  }
  return states;
}
