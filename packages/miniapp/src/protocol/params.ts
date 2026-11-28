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

/** Where a game run is. `crashed` waits for the host: a restart or a reset. */
export type GamePhase = 'ready' | 'running' | 'paused' | 'crashed';

/** A rectangle in CSS pixels, relative to the web view, that the host draws over. */
export interface GameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A small map of finite numbers under plain keys, in the game's own vocabulary. */
export type GameStats = Readonly<Record<string, number>>;

/** A run's result, as the page reports it in `game.over`. */
export interface GameOver {
  /** A safe non-negative integer: for a ranked game it is what gets submitted. */
  score: number;
  ticks: number;
  /** What ended the run, in the game's own vocabulary. */
  hit: string | null;
  /** How many times the run was continued. */
  revives: number;
  /** How many more continuations the page would offer. */
  revivesLeft: number;
  /**
   * The validator a ranked page was built for, `<gameId>@<n>`. Ranked results
   * are verified outside the page.
   */
  validator?: string;
  /** Figures the result card shows beside the score. Display only, never submitted. */
  stats?: GameStats;
  /** How the run was played. Never shown or submitted. */
  telemetry?: GameStats;
}

const HAPTIC: ReadonlySet<string> = new Set<HapticStyle>(['light', 'medium', 'heavy', 'soft', 'rigid', 'error', 'success']);
const GAME_PHASES: ReadonlySet<string> = new Set<GamePhase>(['ready', 'running', 'paused', 'crashed']);
const HIT_MAX_LENGTH = 32;
const STATS_MAX_KEYS = 8;
const TELEMETRY_MAX_KEYS = 12;
const STAT_KEY = /^[a-zA-Z][a-zA-Z0-9]{0,23}$/;
const VALIDATOR = /^[a-z0-9-]+@[0-9]+$/;
const VALIDATOR_MAX_LENGTH = 64;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function shortString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

/** A non-negative integer that survives JSON exactly: a score is submitted as is. */
export function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** A rectangle rebuilt from its four fields, or null. */
function parseRect(value: unknown): GameRect | null {
  if (!isRecord(value)) return null;
  const { x, y, width, height } = value;
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(width) || !isFiniteNumber(height)) return null;
  if (width < 0 || height < 0) return null;
  return { x, y, width, height };
}

/** A plain key that does not shadow what every object inherits: `toString`, `valueOf` and the rest. */
function isStatKey(key: string): boolean {
  return STAT_KEY.test(key) && !(key in Object.prototype);
}

/** A small map of finite numbers under plain keys, rebuilt; anything else is null. */
function parseStats(value: unknown, maxKeys: number): GameStats | null {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.length === 0 || entries.length > maxKeys) return null;
  const out: Record<string, number> = {};
  for (const [key, n] of entries) {
    if (!isStatKey(key) || !isFiniteNumber(n)) return null;
    out[key] = n;
  }
  return out;
}

/**
 * `game.over`, rebuilt from its declared fields only, since the score is what
 * gets submitted. The counts are required; `validator`, `stats` and
 * `telemetry` are optional, and a malformed one is dropped alone rather than
 * the result.
 */
function parseGameOver(p: Record<string, unknown>): GameOver | null {
  if (!isCount(p.score) || !isCount(p.ticks) || !isCount(p.revives) || !isCount(p.revivesLeft)) return null;
  if (p.hit !== null && (typeof p.hit !== 'string' || p.hit.length > HIT_MAX_LENGTH)) return null;
  // `+ 0` turns a -0 into 0.
  const over: GameOver = {
    score: p.score + 0,
    ticks: p.ticks + 0,
    hit: p.hit,
    revives: p.revives + 0,
    revivesLeft: p.revivesLeft + 0,
  };
  if (typeof p.validator === 'string' && p.validator.length <= VALIDATOR_MAX_LENGTH && VALIDATOR.test(p.validator)) {
    over.validator = p.validator;
  }
  const stats = parseStats(p.stats, STATS_MAX_KEYS);
  if (stats) over.stats = stats;
  const telemetry = parseStats(p.telemetry, TELEMETRY_MAX_KEYS);
  if (telemetry) over.telemetry = telemetry;
  return over;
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
    shortString(p.placement, 64) ? { placement: p.placement } : null,

  // A malformed rect is dropped alone: the handshake must not hang on it.
  gameReady: (p: Record<string, unknown>): { rect?: GameRect } => {
    const rect = parseRect(p.rect);
    return rect ? { rect } : {};
  },

  gameStart: (): Record<string, never> => ({}),

  gamePhase: (p: Record<string, unknown>): { phase: GamePhase } | null =>
    typeof p.phase === 'string' && GAME_PHASES.has(p.phase) ? { phase: p.phase as GamePhase } : null,

  gameLayout: (p: Record<string, unknown>): { rect: GameRect } | null => {
    const rect = parseRect(p.rect);
    return rect ? { rect } : null;
  },

  gameOver: parseGameOver,
};
