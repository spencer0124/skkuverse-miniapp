import { PLACEMENT_PATTERN } from './ads';
import { FUNCTION_NAME_PATTERN } from './callable';
import { parseShellPatch, type ShellPatch } from './shell';

/**
 * The params of each method and the guard that validates them. A guard returns
 * the params rebuilt from their declared fields, or null; `methods.ts` names
 * each one in the registry.
 */

/**
 * `light`, `medium`, `heavy`, `soft` and `rigid` are impact taps. `error` is a
 * short, hard tap for a slip, not the notification pattern, which is too long
 * to repeat. `success` is that notification pattern, for a moment that comes
 * at most once a run.
 */
export type HapticStyle = 'light' | 'medium' | 'heavy' | 'soft' | 'rigid' | 'error' | 'success';

const HAPTIC: ReadonlySet<string> = new Set<HapticStyle>(['light', 'medium', 'heavy', 'soft', 'rigid', 'error', 'success']);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function shortString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

function isHttpUrl(value: unknown): value is string {
  if (!shortString(value, 2048)) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export const guards = {
  hapticImpact: (p: Record<string, unknown>): { style: HapticStyle } | null =>
    typeof p.style === 'string' && HAPTIC.has(p.style) ? { style: p.style as HapticStyle } : null,

  linkOpen: (p: Record<string, unknown>): { url: string; appUrl?: string } | null => {
    if (!isHttpUrl(p.url)) return null;
    if (p.appUrl === undefined) return { url: p.url };
    return shortString(p.appUrl, 512) ? { url: p.url, appUrl: p.appUrl } : null;
  },

  mapOpenPlace: (p: Record<string, unknown>): { place: string } | null => (shortString(p.place, 128) ? { place: p.place } : null),

  miniappOpen: (p: Record<string, unknown>): { target: string } | null => (shortString(p.target, 128) ? { target: p.target } : null),

  shareOpen: (p: Record<string, unknown>): { url: string; text?: string } | null => {
    if (!isHttpUrl(p.url)) return null;
    if (p.text === undefined) return { url: p.url };
    return shortString(p.text, 512) ? { url: p.url, text: p.text } : null;
  },

  analyticsTrack: (p: Record<string, unknown>): { event: string; params?: Record<string, unknown> } | null => {
    if (!shortString(p.event, 64)) return null;
    if (p.params === undefined) return { event: p.event };
    return isRecord(p.params) ? { event: p.event, params: p.params } : null;
  },

  appReady: (): Record<string, never> => ({}),

  appClose: (): Record<string, never> => ({}),

  appInterceptBack: (p: Record<string, unknown>): { enabled: boolean } | null =>
    typeof p.enabled === 'boolean' ? { enabled: p.enabled } : null,

  shellSet: (p: Record<string, unknown>): ShellPatch | null => parseShellPatch(p),

  backendCall: (p: Record<string, unknown>): { fn: string; data?: unknown } | null => {
    if (typeof p.fn !== 'string' || !FUNCTION_NAME_PATTERN.test(p.fn)) return null;
    return p.data === undefined ? { fn: p.fn } : { fn: p.fn, data: p.data };
  },

  adsShowRewarded: (p: Record<string, unknown>): { placement: string } | null =>
    typeof p.placement === 'string' && PLACEMENT_PATTERN.test(p.placement) ? { placement: p.placement } : null,

  leaderboardOpen: (): Record<string, never> => ({}),
};
