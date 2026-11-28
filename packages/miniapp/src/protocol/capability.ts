/**
 * What a page may ask the host for. The host grants a capability only when the
 * registry's copy of the manifest declares it, so a page cannot grant itself
 * one. `presentation` is not here: it grants nothing.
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
  'leaderboard',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** Which bar the host draws over a page: the shell's full bar, or a game's transparent bar with only the close button. */
export type Presentation = 'shell' | 'game';

/**
 * What the host says about one capability.
 * - `granted`: the manifest declares it and this host serves it.
 * - `not_declared`: the manifest does not declare it.
 * - `unsupported`: the manifest declares it and this host cannot serve it, or the
 *   host's map does not name it. The usual cause is a host older than this SDK,
 *   which has never heard of a newer capability.
 */
export type CapabilityState = 'granted' | 'not_declared' | 'unsupported';

/**
 * What the host injects: the state of each capability it knows. A key it leaves
 * out reads as `unsupported`, so a host older than the SDK is still a host.
 */
export type CapabilityMap = Readonly<Partial<Record<Capability, CapabilityState>>>;

const STATES: ReadonlySet<unknown> = new Set<CapabilityState>(['granted', 'not_declared', 'unsupported']);

/**
 * What a host's map says about `capability`. A key the map leaves out, an
 * inherited key, and a value that is not one of the three states, read as
 * `unsupported`: the page is told nothing it can act on, and nothing breaks.
 * WHY: only an own key is a grant, so a polluted `Object.prototype` or a map built on another object grants nothing.
 */
export function capabilityState(map: Readonly<Partial<Record<Capability, unknown>>>, capability: Capability): CapabilityState {
  const state = Object.hasOwn(map, capability) ? map[capability] : undefined;
  return STATES.has(state) ? (state as CapabilityState) : 'unsupported';
}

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
