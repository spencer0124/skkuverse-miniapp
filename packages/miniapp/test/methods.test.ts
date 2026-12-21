import { describe, expect, it, vi } from 'vitest';
import {
  callableName,
  CAPABILITIES,
  capabilityState,
  findMethod,
  grantState,
  MAX_PARAMS_BYTES,
  METHODS,
  parseMessage,
  resolveCapabilities,
  type Capability,
  type CapabilityState,
  type Method,
  type PageGrants,
} from '../src/protocol';

const bytes = (text: string) => new TextEncoder().encode(text).length;
const wire = (value: unknown) => JSON.stringify(value);

const CASES: Record<Method, { valid: Record<string, unknown>; invalid: Record<string, unknown>[] }> = {
  'haptic.impact': { valid: { style: 'rigid' }, invalid: [{}, { style: 'huge' }, { style: 3 }] },
  'link.open': {
    valid: { url: 'https://example.com', appUrl: 'spotify:track:1' },
    invalid: [{}, { url: 'javascript:alert(1)' }, { url: 'https://example.com', appUrl: '' }],
  },
  'map.openPlace': { valid: { place: 'event:42' }, invalid: [{}, { place: '' }, { place: 'x'.repeat(129) }] },
  'miniapp.open': { valid: { target: 'mukja/menu' }, invalid: [{}, { target: 7 }] },
  'share.open': {
    valid: { url: 'https://skkuverse.com/p/m/x', text: 'hi' },
    invalid: [{}, { url: 'skkuverse:///m/x' }, { url: 'https://example.com', text: '' }],
  },
  'analytics.track': { valid: { event: 'spin', params: { n: 1 } }, invalid: [{}, { event: '' }, { event: 'spin', params: [] }] },
  'app.ready': { valid: {}, invalid: [] },
  'app.close': { valid: {}, invalid: [] },
  'app.interceptBack': { valid: { enabled: true }, invalid: [{}, { enabled: 'yes' }, { enabled: 1 }] },
  'shell.set': { valid: { statusBar: 'light' }, invalid: [{}, { bar: 'top' }, { statusBar: 'green' }] },
  'backend.call': {
    valid: { fn: 'submit', data: { score: 120 } },
    invalid: [{}, { fn: '' }, { fn: 'Submit' }, { fn: 'has_underscore' }, { fn: 'a'.repeat(41) }, { fn: 7 }],
  },
  'ads.showRewarded': {
    valid: { placement: 'double-coins' },
    invalid: [{}, { placement: '' }, { placement: 'x'.repeat(65) }, { placement: 'Revive' }, { placement: 'has_underscore' }, { placement: '1st' }, { placement: 'a'.repeat(33) }, { placement: 7 }],
  },
  'leaderboard.open': { valid: {}, invalid: [] },
};

const message = (name: Method, params: unknown) => {
  const entry = findMethod(name)!;
  return entry.kind === 'request' ? wire({ id: 'r1-abc', method: name, params }) : wire({ method: name, params });
};

function padded(params: Record<string, unknown>, total: number, filler = 'x'): Record<string, unknown> | null {
  const base = bytes(JSON.stringify({ ...params, pad: '' }));
  const room = total - base;
  if (room < 0) return null;
  const count = Math.floor(room / bytes(filler));
  return { ...params, pad: filler.repeat(count) };
}

describe('the method registry', () => {
  it('names every method <namespace>.<verb>, once', () => {
    const names = METHODS.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+\.[a-zA-Z]+$/);
  });

  it('gives a request a timeout, or null to wait for its response without limit, and a notification none', () => {
    for (const entry of METHODS) {
      if (entry.kind === 'request') {
        const { timeoutMs } = entry as { timeoutMs: number | null };
        if (timeoutMs !== null) expect(timeoutMs, entry.name).toBeGreaterThan(0);
      } else expect('timeoutMs' in entry, entry.name).toBe(false);
    }
  });

  it('lets one request wait without a clock, a rewarded ad: adding a second is a decision to take elsewhere', () => {
    const open = METHODS.filter((entry) => entry.kind === 'request' && entry.timeoutMs === null).map((entry) => entry.name);
    expect(open).toEqual(['ads.showRewarded']);
  });

  it('unlocks every method with a capability or every page, and every capability unlocks one', () => {
    const grants = new Set<string>(METHODS.map((entry) => entry.grant));
    for (const capability of CAPABILITIES) expect(grants.has(capability), capability).toBe(true);
    for (const entry of METHODS) {
      const known = entry.grant === 'every-page' || (CAPABILITIES as readonly string[]).includes(entry.grant);
      expect(known, entry.name).toBe(true);
    }
  });

  it('serves the app namespace to every page, so no manifest has to declare what a page needs to start, close or take the back button', () => {
    const app = METHODS.filter((entry) => entry.name.startsWith('app.'));
    expect(app.map((entry) => entry.name)).toEqual(['app.ready', 'app.close', 'app.interceptBack']);
    for (const entry of app) {
      expect(entry.grant, entry.name).toBe('every-page');
      expect(entry.kind, entry.name).toBe('notify');
    }
  });

  it('closes the every-page set at three methods: a page cannot detect one, so adding a fourth is a decision to take elsewhere', () => {
    const everyPage = METHODS.filter((entry) => entry.grant === 'every-page').map((entry) => entry.name);
    expect([...everyPage].sort()).toEqual(['app.close', 'app.interceptBack', 'app.ready']);
  });

  it('has no game method and no game grant: the presentation picks the host bar and grants nothing', () => {
    expect(METHODS.filter((entry) => entry.name.startsWith('game.'))).toEqual([]);
    expect(METHODS.filter((entry) => (entry.grant as string) === 'game')).toEqual([]);
    for (const name of ['game.ready', 'game.start', 'game.phase', 'game.layout', 'game.over']) expect(findMethod(name), name).toBeUndefined();
  });

  it('gives backend.call a larger params cap than the 2048 a small method has', () => {
    expect(findMethod('backend.call')!.maxParamsBytes).toBeGreaterThan(2048);
    expect(findMethod('haptic.impact')!.maxParamsBytes).toBe(2048);
  });

  it('knows no method it does not list', () => {
    expect(findMethod('toString')).toBeUndefined();
    expect(findMethod('game.haptic')).toBeUndefined();
    expect(findMethod('game.revive')).toBeUndefined();
  });
});

describe.each(METHODS.map((entry) => [entry.name] as const))('%s', (name) => {
  const entry = findMethod(name)!;
  const { valid, invalid } = CASES[name];

  it('keeps the params its guard accepts, rebuilt', () => {
    const parsed = parseMessage(message(name, { ...valid, stray: 1 }));
    expect(parsed).not.toBeNull();
    if (entry.kind === 'notify') expect(parsed).toEqual({ method: name, params: entry.guard(valid) });
    else expect(parsed).toEqual({ id: 'r1-abc', method: name, params: entry.guard(valid) });
    expect(entry.guard(valid)).not.toBeNull();
  });

  it.each(invalid.map((params) => [JSON.stringify(params), params] as const))('refuses %s', (_label, params) => {
    expect(entry.guard(params)).toBeNull();
    const parsed = parseMessage(message(name, params));
    if (entry.kind === 'notify') expect(parsed).toBeNull();
    else expect(parsed).toEqual({ id: 'r1-abc', method: name, params: null });
  });

  it('accepts params of exactly its cap and drops one byte more', () => {
    const atCap = padded(valid, entry.maxParamsBytes)!;
    expect(bytes(JSON.stringify(atCap))).toBe(entry.maxParamsBytes);
    expect(parseMessage(message(name, atCap))).not.toBeNull();
    const over = { ...atCap, pad: `${atCap.pad as string}x` };
    expect(bytes(JSON.stringify(over))).toBe(entry.maxParamsBytes + 1);
    expect(parseMessage(message(name, over))).toBeNull();
  });

  it('counts the cap in UTF-8 bytes, not characters', () => {
    const fits = padded(valid, entry.maxParamsBytes, '가')!;
    expect(bytes(JSON.stringify(fits))).toBeLessThanOrEqual(entry.maxParamsBytes);
    expect(parseMessage(message(name, fits))).not.toBeNull();
    const over = { ...fits, pad: `${fits.pad as string}가` };
    expect(bytes(JSON.stringify(over))).toBeGreaterThan(entry.maxParamsBytes);
    expect(JSON.stringify(over).length).toBeLessThan(entry.maxParamsBytes);
    expect(parseMessage(message(name, over))).toBeNull();
  });
});

describe('parseMessage', () => {
  it('drops a message too large to parse, whatever its params weigh', () => {
    const junk = 'x'.repeat(20_000);
    expect(parseMessage(wire({ method: 'haptic.impact', params: { style: 'light' }, junk }))).toBeNull();
    expect(parseMessage(wire({ method: 'haptic.impact', params: { style: 'light' }, junk: '가'.repeat(6_000) }))).toBeNull();
  });

  it('keeps a request for a method it does not know, with no params, at the small cap', () => {
    expect(parseMessage(wire({ id: 'r1', method: 'demo.echo', params: { n: 1 } }))).toEqual({
      id: 'r1',
      method: 'demo.echo',
      params: null,
    });
    const atCap = padded({}, 2048)!;
    expect(parseMessage(wire({ id: 'r1', method: 'demo.echo', params: atCap }))).not.toBeNull();
    expect(parseMessage(wire({ id: 'r1', method: 'demo.echo', params: { ...atCap, pad: `${atCap.pad as string}x` } }))).toBeNull();
  });

  it('keeps a request that names a notify method, for the app to refuse, and drops a notification that names a request method', () => {
    expect(parseMessage(wire({ id: 'r1', method: 'haptic.impact', params: { style: 'light' } }))).not.toBeNull();
    expect(parseMessage(wire({ method: 'backend.call', params: { fn: 'submit' } }))).toBeNull();
    expect(parseMessage(wire({ method: 'ads.showRewarded', params: { placement: 'revive' } }))).toBeNull();
  });

  it('drops a game.* notification as an unknown method, and keeps a game.* request with no params, for the app to answer unsupported', () => {
    for (const method of ['game.ready', 'game.start', 'game.phase', 'game.layout', 'game.over']) {
      expect(parseMessage(wire({ method, params: {} })), method).toBeNull();
      expect(parseMessage(wire({ id: 'r1', method, params: {} })), method).toEqual({ id: 'r1', method, params: null });
    }
    expect(parseMessage(wire({ method: 'game.over', params: { score: 120, ticks: 600, hit: null, revives: 0, revivesLeft: 0 } }))).toBeNull();
  });

  it('refuses a request id that is not a short token', () => {
    expect(parseMessage(wire({ id: 'bad id!', method: 'backend.call', params: { fn: 'submit' } }))).toBeNull();
    expect(parseMessage(wire({ id: 'x'.repeat(65), method: 'backend.call', params: { fn: 'submit' } }))).toBeNull();
    expect(parseMessage(wire({ id: 7, method: 'backend.call', params: { fn: 'submit' } }))).toBeNull();
  });

  it('merges game.haptic into haptic.impact: there is one style union and no game.haptic', () => {
    for (const style of ['light', 'medium', 'heavy', 'soft', 'rigid', 'error', 'success']) {
      expect(parseMessage(wire({ method: 'haptic.impact', params: { style } }))).toEqual({ method: 'haptic.impact', params: { style } });
    }
    expect(parseMessage(wire({ method: 'game.haptic', params: { style: 'light' } }))).toBeNull();
  });
});

describe('parseMessage, the size of the whole message', () => {
  const MAX_MESSAGE_BYTES = MAX_PARAMS_BYTES + 256;
  const withJunk = (junk: string) => wire({ method: 'haptic.impact', params: { style: 'light' }, junk });
  const weighing = (total: number, filler: string) => {
    const room = total - bytes(withJunk(''));
    const unit = bytes(filler);
    return withJunk(filler.repeat(Math.floor(room / unit)) + 'x'.repeat(room % unit));
  };

  it.each([
    ['one byte', 'x'],
    ['three bytes', '가'],
    ['four bytes, a surrogate pair', '😀'],
  ])('takes a message of exactly the limit and drops one byte more, counting a character of %s', (_label, filler) => {
    const atLimit = weighing(MAX_MESSAGE_BYTES, filler);
    const over = weighing(MAX_MESSAGE_BYTES + 1, filler);
    expect(bytes(atLimit)).toBe(MAX_MESSAGE_BYTES);
    expect(bytes(over)).toBe(MAX_MESSAGE_BYTES + 1);
    expect(parseMessage(atLimit)).toEqual({ method: 'haptic.impact', params: { style: 'light' } });
    expect(parseMessage(over)).toBeNull();
  });

  it('drops a message that is not a string', () => {
    expect(parseMessage(undefined)).toBeNull();
    expect(parseMessage({ method: 'app.close' })).toBeNull();
  });
});

describe('parseMessage, a request', () => {
  it('hands the app the params its guard rebuilt and never the page\'s own object', () => {
    const sent = { fn: 'submit', data: { score: 3 }, stray: 'x' };
    const parsed = parseMessage(wire({ id: 'r1', method: 'backend.call', params: sent }));
    expect(parsed).toEqual({ id: 'r1', method: 'backend.call', params: { fn: 'submit', data: { score: 3 } } });
    expect(parsed && 'params' in parsed && parsed.params).not.toHaveProperty('stray');
  });

  it('is dropped when its params outweigh the method\'s limit, though it carries an id: the SDK answers invalid_params before it is sent', () => {
    const over = { fn: 'submit', data: 'x'.repeat(findMethod('backend.call')!.maxParamsBytes) };
    expect(parseMessage(wire({ id: 'r1', method: 'backend.call', params: over }))).toBeNull();
    expect(parseMessage(wire({ id: 'r1', method: 'ads.showRewarded', params: { placement: 'x'.repeat(2048) } }))).toBeNull();
  });
});

describe('parseMessage, a payload JSON.stringify cannot take', () => {
  it('survives the deepest object the size limit lets through', () => {
    const deep = JSON.parse(`{"a":`.repeat(3_000) + '1' + '}'.repeat(3_000));
    expect(() => parseMessage(wire({ method: 'analytics.track', params: { event: 'x', params: deep } }))).not.toThrow();
  });

  it('returns null where the engine\'s stack gives out inside JSON.stringify, as Hermes\'s does on a deep payload', () => {
    const real = JSON.stringify;
    const spy = vi.spyOn(JSON, 'stringify').mockImplementation((value, ...rest) => {
      if (value !== null && typeof value === 'object' && 'event' in value && (value as { event: unknown }).event === 'deep') {
        throw new RangeError('Maximum call stack size exceeded');
      }
      return real(value, ...(rest as [never, never]));
    });
    try {
      const raw = wire({ method: 'analytics.track', params: { event: 'deep' } });
      expect(parseMessage(raw)).toBeNull();
      expect(parseMessage(wire({ id: 'r1', method: 'backend.call', params: { fn: 'deep', event: 'deep' } }))).toBeNull();
      spy.mockRestore();
      expect(parseMessage(raw)).toEqual({ method: 'analytics.track', params: { event: 'deep' } });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('cancel', () => {
  it('parses to the id it cancels', () => {
    expect(parseMessage(wire({ cancel: { id: 'r1-abc' } }))).toEqual({ cancel: { id: 'r1-abc' } });
    expect(parseMessage(wire({ cancel: { id: 'r1-abc', reason: 'left the screen' } }))).toEqual({ cancel: { id: 'r1-abc' } });
  });

  it.each([
    ['a bare id', { cancel: 'r1' }],
    ['no id', { cancel: {} }],
    ['a number id', { cancel: { id: 7 } }],
    ['an id that is not a token', { cancel: { id: 'bad id!' } }],
    ['an id that is too long', { cancel: { id: 'x'.repeat(65) } }],
    ['null', { cancel: null }],
    ['a list', { cancel: ['r1'] }],
    ['a method beside it', { cancel: { id: 'r1' }, method: 'backend.call' }],
    ['a request id beside it', { cancel: { id: 'r1' }, id: 'r1' }],
  ])('drops a cancel with %s', (_label, body) => {
    expect(parseMessage(wire(body))).toBeNull();
  });
});

describe('grantState', () => {
  const page = (declared: Capability[], supported: Capability[]): PageGrants => ({
    capabilities: resolveCapabilities(declared, supported),
  });

  it('follows the capability a method needs', () => {
    const haptic = findMethod('haptic.impact')!;
    expect(grantState(haptic, page(['haptic'], ['haptic']))).toBe('granted');
    expect(grantState(haptic, page([], ['haptic']))).toBe('not_declared');
    expect(grantState(haptic, page(['haptic'], []))).toBe('unsupported');
  });

  it('reads a capability its map leaves out as unsupported, as a host older than the SDK would', () => {
    const older: PageGrants = { capabilities: { haptic: 'granted' } };
    expect(grantState(findMethod('haptic.impact')!, older)).toBe('granted');
    expect(grantState(findMethod('share.open')!, older)).toBe('unsupported');
    expect(grantState(findMethod('backend.call')!, older)).toBe('unsupported');
    expect(grantState(findMethod('ads.showRewarded')!, { capabilities: {} })).toBe('unsupported');
  });

  it('reads a state it does not know as unsupported', () => {
    const odd = { capabilities: { haptic: 'maybe', link: 7, share: null, map: 'GRANTED' } } as unknown as PageGrants;
    for (const method of ['haptic.impact', 'link.open', 'share.open', 'map.openPlace'] as const) {
      expect(grantState(findMethod(method)!, odd), method).toBe('unsupported');
    }
  });

  it('serves an every-page method to a page whose map is empty, and a capability method to none', () => {
    const empty: PageGrants = { capabilities: {} };
    expect(grantState(findMethod('app.ready')!, empty)).toBe('granted');
    for (const entry of METHODS.filter((method) => method.grant !== 'every-page')) {
      expect(grantState(entry, empty), entry.name).toBe('unsupported');
    }
  });

  it('grants an every-page method to any page, declaring nothing', () => {
    for (const name of ['app.ready', 'app.close', 'app.interceptBack'] as const) {
      expect(grantState(findMethod(name)!, page([], [])), name).toBe('granted');
    }
  });

  it('grants a capability method to the declared capability alone, whatever bar the page gets', () => {
    for (const entry of METHODS.filter((method) => method.grant !== 'every-page')) {
      const needs = entry.grant as Capability;
      const others = CAPABILITIES.filter((capability) => capability !== needs);
      expect(grantState(entry, page([needs], [needs])), entry.name).toBe('granted');
      expect(grantState(entry, page(others, others)), entry.name).toBe('not_declared');
    }
  });
});

describe('capabilityState', () => {
  it('returns the state a map names, and unsupported for a key it leaves out or a value that is no state', () => {
    expect(capabilityState({ haptic: 'granted', link: 'not_declared', share: 'unsupported' }, 'haptic')).toBe('granted');
    expect(capabilityState({ haptic: 'granted', link: 'not_declared', share: 'unsupported' }, 'link')).toBe('not_declared');
    expect(capabilityState({ haptic: 'granted', link: 'not_declared', share: 'unsupported' }, 'share')).toBe('unsupported');
    expect(capabilityState({ haptic: 'granted' }, 'map')).toBe('unsupported');
    expect(capabilityState({}, 'ads.rewarded')).toBe('unsupported');
    for (const bad of ['maybe', '', 'Granted', 0, 1, true, null, undefined, {}, []]) {
      expect(capabilityState({ haptic: bad }, 'haptic'), String(bad)).toBe('unsupported');
    }
  });
});

describe('capabilityState, with a map that inherits', () => {
  it('reads a key the map inherits as unsupported: only an own key is a grant', () => {
    const inherited = Object.create({ haptic: 'granted', link: 'granted' }) as Record<string, unknown>;
    inherited.link = 'not_declared';
    expect(capabilityState(inherited, 'haptic')).toBe('unsupported');
    expect(capabilityState(inherited, 'link')).toBe('not_declared');
    expect(grantState(findMethod('haptic.impact')!, { capabilities: inherited })).toBe('unsupported');
  });

  it('is not granted a capability by a polluted Object.prototype', () => {
    Object.defineProperty(Object.prototype, 'share', { value: 'granted', configurable: true, enumerable: false });
    try {
      expect(capabilityState({}, 'share')).toBe('unsupported');
      expect(capabilityState({ haptic: 'granted' }, 'share')).toBe('unsupported');
    } finally {
      delete (Object.prototype as Record<string, unknown>).share;
    }
  });
});

describe('resolveCapabilities', () => {
  it('reports not_declared over unsupported when both apply', () => {
    const states = resolveCapabilities(['haptic', 'share'], ['haptic']);
    expect(states.haptic).toBe('granted');
    expect(states.share).toBe('unsupported');
    expect(states.link).toBe('not_declared');
    const none = resolveCapabilities([], []);
    expect(new Set(Object.values(none))).toEqual(new Set<CapabilityState>(['not_declared']));
  });

  it('names every capability', () => {
    expect(Object.keys(resolveCapabilities([], [])).sort()).toEqual([...CAPABILITIES].sort());
  });
});

describe('callableName', () => {
  it('maps a miniapp id and a function to the Cloud Functions name', () => {
    expect(callableName('wave-run', 'submit')).toBe('mini_wave_run_submit');
    expect(callableName('mukja', 'getMenu')).toBe('mini_mukja_getMenu');
  });

  it('names one (id, fn) pair per callable, so two pairs never share a name', () => {
    const ids = ['a', 'b', 'a-b', 'a-b-c', 'ab', 'wave-run', 'wave', 'run', 'wave-run-2', '1', '1-1'];
    const fns = ['a', 'b', 'ab', 'run', 'runSubmit', 'submit', 'x1', 'run2'];
    const seen = new Map<string, string>();
    for (const id of ids) {
      for (const fn of fns) {
        const name = callableName(id, fn);
        expect(seen.get(name), `${name} from ${id}/${fn} and ${seen.get(name)}`).toBeUndefined();
        seen.set(name, `${id}/${fn}`);
      }
    }
    expect(seen.size).toBe(ids.length * fns.length);
  });
});
