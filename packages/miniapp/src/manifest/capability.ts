import { z } from 'zod';

/**
 * What a page may ask the host for. The host grants a capability only when
 * the registry's copy of the manifest declares it, so a page cannot grant
 * itself one. The game lifecycle is not here: `presentation: "game"` implies
 * it.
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

export const capabilitySchema = z.enum(CAPABILITIES);
