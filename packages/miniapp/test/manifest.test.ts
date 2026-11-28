import { readFileSync } from 'node:fs';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  CAPABILITIES,
  ID_PATTERN,
  ManifestError,
  parseManifest,
  type Capability,
  type GameManifest,
  type Manifest,
  type ManifestIssue,
  type ShellManifest,
} from '../src/manifest';
import { callableName, type Presentation, type ShellConfig } from '../src/protocol';

type Json = Record<string, any>;

const read = (name: string): Json =>
  JSON.parse(readFileSync(new URL(`./fixtures/manifest/${name}.json`, import.meta.url), 'utf8'));
const shellApp = () => read('shell-stage-timetable');
const gameApp = () => read('game-wave-run');

/** `base` with `change` applied to a copy. */
function edit(base: Json, change: (copy: Json) => void): Json {
  const copy = structuredClone(base);
  change(copy);
  return copy;
}

function rejected(value: unknown): readonly ManifestIssue[] {
  try {
    parseManifest(value);
  } catch (error) {
    expect(error).toBeInstanceOf(ManifestError);
    return (error as ManifestError).issues;
  }
  throw new Error('parseManifest accepted a manifest that must fail');
}

const paths = (value: unknown) => rejected(value).map((issue) => issue.path);
const messageAt = (value: unknown, path: string) => rejected(value).find((issue) => issue.path === path)?.message;

const withBackend = (backend: Json, capabilities: Capability[] = []) =>
  edit(shellApp(), (m) => {
    m.backend = backend;
    m.capabilities = capabilities;
  });

describe('the examples', () => {
  it('parse unchanged: parsing adds, drops and rewrites nothing', () => {
    expect(parseManifest(shellApp())).toEqual(shellApp());
    expect(parseManifest(gameApp())).toEqual(gameApp());
  });
});

describe('presentation', () => {
  it('a shell needs its shell block', () => {
    expect(paths(edit(shellApp(), (m) => delete m.shell))).toEqual(['shell']);
  });

  it('a game declares no block of its own', () => {
    expect(Object.keys(parseManifest(gameApp())).sort()).toEqual(['$schema', 'backend', 'capabilities', 'id', 'presentation']);
    expectTypeOf<GameManifest>().not.toHaveProperty('game');
    expectTypeOf<ShellManifest>().not.toHaveProperty('game');
  });

  it('a game refuses a game key, as a key this version does not know', () => {
    for (const block of [{}, { title: { ko: '파도' } }, null]) {
      const manifest = edit(gameApp(), (m) => (m.game = block));
      expect(paths(manifest)).toEqual(['game']);
      expect(messageAt(manifest, 'game')).toBe('is not a known key');
    }
  });

  it('a shell refuses a game key too', () => {
    const manifest = edit(shellApp(), (m) => (m.game = {}));
    expect(paths(manifest)).toEqual(['game']);
    expect(messageAt(manifest, 'game')).toBe('is not a known key');
  });

  it('a game refuses a shell block', () => {
    const manifest = edit(gameApp(), (m) => (m.shell = shellApp().shell));
    expect(paths(manifest)).toEqual(['shell']);
    expect(messageAt(manifest, 'shell')).toBe('is not allowed when presentation is "game"');
  });

  it("is the protocol's Presentation", () => {
    expectTypeOf<Manifest['presentation']>().toEqualTypeOf<Presentation>();
  });

  it('an unknown or missing presentation names the two it knows', () => {
    for (const manifest of [edit(shellApp(), (m) => (m.presentation = 'widget')), edit(shellApp(), (m) => delete m.presentation)]) {
      expect(messageAt(manifest, 'presentation')).toBe('must be one of "shell", "game"');
    }
  });
});

describe('shell block', () => {
  it('takes every value the app draws', () => {
    for (const bar of ['top', 'bottom', 'none'])
      for (const header of ['opaque', 'overlay'])
        for (const statusBar of ['dark', 'light'])
          expect(() => parseManifest(edit(shellApp(), (m) => (m.shell = { bar, header, statusBar, background: '#0a1B2c' })))).not.toThrow();
  });

  it('has the fields of ./protocol ShellConfig and no others', () => {
    expectTypeOf<ShellManifest['shell']>().toEqualTypeOf<ShellConfig>();
  });

  it('names the field that has a bad value, or none', () => {
    const bad = edit(shellApp(), (m) => {
      m.shell.bar = 'left';
      m.shell.header = 'solid';
      m.shell.statusBar = 'blue';
      m.shell.background = '#FFF';
    });
    expect(paths(bad)).toEqual(['shell.bar', 'shell.header', 'shell.statusBar', 'shell.background']);
    for (const key of ['bar', 'header', 'statusBar', 'background']) {
      expect(paths(edit(shellApp(), (m) => delete m.shell[key]))).toEqual([`shell.${key}`]);
    }
  });
});

describe('backend', () => {
  it('none, pages, firebase and http each parse', () => {
    expect(parseManifest(withBackend({ kind: 'none' })).backend).toEqual({ kind: 'none' });
    expect(parseManifest(withBackend({ kind: 'pages' })).backend).toEqual({ kind: 'pages' });
    expect(parseManifest(withBackend({ kind: 'firebase', functions: ['submit', 'startRun2'] }, ['backend'])).backend).toEqual({
      kind: 'firebase',
      functions: ['submit', 'startRun2'],
    });
    expect(parseManifest(withBackend({ kind: 'http', origins: ['https://api.skku.example', 'https://localhost:8443'] })).backend).toEqual({
      kind: 'http',
      origins: ['https://api.skku.example', 'https://localhost:8443'],
    });
  });

  it('is required, and its kind must be a known one', () => {
    expect(paths(edit(shellApp(), (m) => delete m.backend))).toEqual(['backend']);
    expect(messageAt(withBackend({ kind: 'grpc' }), 'backend.kind')).toBe('must be one of "none", "firebase", "pages", "http"');
    expect(paths(withBackend({}))).toEqual(['backend.kind']);
  });

  it('a kind refuses the fields of another', () => {
    expect(paths(withBackend({ kind: 'none', functions: ['a'] }))).toEqual(['backend.functions']);
    expect(paths(withBackend({ kind: 'pages', origins: ['https://a.example'] }))).toEqual(['backend.origins']);
    expect(paths(withBackend({ kind: 'http', origins: ['https://a.example'], functions: ['a'] }))).toEqual(['backend.functions']);
    expect(paths(withBackend({ kind: 'firebase', functions: ['a'], origins: ['https://a.example'] }, ['backend']))).toEqual(['backend.origins']);
  });

  describe('firebase functions', () => {
    const functions = (names: unknown) => withBackend({ kind: 'firebase', functions: names }, ['backend']);

    it('need at least one name', () => {
      expect(paths(functions([]))).toEqual(['backend.functions']);
      expect(paths(edit(functions(['a']), (m) => delete m.backend.functions))).toEqual(['backend.functions']);
    });

    it('take a lowercase first letter, then letters and digits up to 40 characters', () => {
      expect(() => parseManifest(functions(['a', 'submitScore', `x${'y'.repeat(39)}`]))).not.toThrow();
    });

    it('refuse a name the host could not map to a Cloud Functions name', () => {
      for (const name of ['submit-score', 'submit_score', 'Submit', '1submit', 'submit score', '', `x${'y'.repeat(40)}`]) {
        expect(paths(functions([name]))).toEqual(['backend.functions[0]']);
      }
      expect(paths(functions([7]))).toEqual(['backend.functions[0]']);
    });

    it('refuse a name twice, naming the second', () => {
      const issues = rejected(functions(['a', 'b', 'a']));
      expect(issues).toEqual([{ path: 'backend.functions[2]', message: 'duplicate "a"' }]);
    });
  });

  describe('callable names', () => {
    // The host calls `callableName(id, fn)`, and a Cloud Functions name has at most 63 characters.
    const callables = (id: string, names: string[]) =>
      edit(withBackend({ kind: 'firebase', functions: names }, ['backend']), (m) => {
        m.id = id;
      });
    const longest = `x${'y'.repeat(39)}`;

    it('fit for wave-run, whatever the function name', () => {
      expect(callableName('wave-run', 'submit')).toBe('mini_wave_run_submit');
      expect(() => parseManifest(callables('wave-run', ['submit', 'startRun', longest]))).not.toThrow();
      expect(callableName('wave-run', longest).length).toBe(54);
    });

    it('take exactly 63 characters, and refuse 64, naming the function', () => {
      const id = 'a'.repeat(17);
      expect(callableName(id, longest)).toHaveLength(63);
      expect(() => parseManifest(callables(id, [longest]))).not.toThrow();

      const tooLong = 'a'.repeat(18);
      expect(callableName(tooLong, longest)).toHaveLength(64);
      expect(paths(callables(tooLong, [longest]))).toEqual(['backend.functions[0]']);
    });

    it('count a hyphen in the id as the one character it becomes', () => {
      const id = `${'a-'.repeat(8)}a`;
      expect(id).toHaveLength(17);
      expect(callableName(id, longest)).toHaveLength(63);
      expect(() => parseManifest(callables(id, [longest]))).not.toThrow();
    });

    it('name each function that is too long, and only those', () => {
      const id = 'a'.repeat(30);
      expect(paths(callables(id, ['short', 'x'.repeat(28), 'x'.repeat(27), 'y'.repeat(30)]))).toEqual(['backend.functions[1]', 'backend.functions[3]']);
      expect(messageAt(callables(id, ['x'.repeat(28)]), 'backend.functions[0]')).toBe(
        `the host calls it "mini_${id}_${'x'.repeat(28)}", 64 characters, and a Cloud Functions name has at most 63. Shorten the id or the function name`,
      );
    });

    it('are not counted for a backend that calls no callable', () => {
      const longId = edit(shellApp(), (m) => (m.id = 'a'.repeat(100)));
      expect(() => parseManifest(longId)).not.toThrow();
    });

    it('are left to parseManifest: JSON Schema compares a length only with a constant, so it cannot sum two fields', () => {
      const schema = JSON.parse(readFileSync(new URL('../schema/skkuverse.schema.json', import.meta.url), 'utf8')) as Json;
      const branch = schema.oneOf[0].properties as Json;
      expect(branch.id.maxLength).toBeUndefined();
      expect(JSON.stringify(schema)).not.toContain('"maxLength":63');
    });
  });

  describe('http origins', () => {
    const origins = (list: unknown) => withBackend({ kind: 'http', origins: list });

    it('need at least one', () => {
      expect(paths(origins([]))).toEqual(['backend.origins']);
    });

    it('take an https origin with a DNS name, and optionally a port', () => {
      for (const ok of ['https://a.example', 'https://api.skku.example', 'https://a-b.example:8443', 'https://localhost', 'https://a.b1', 'https://xn--p1ai']) {
        expect(() => parseManifest(origins([ok]))).not.toThrow();
      }
    });

    it('refuse an IP address and a host the URL standard would read as one', () => {
      for (const bad of ['https://127.0.0.1:3000', 'https://999.0.0.1', 'https://test.42', 'https://a.0x1', 'https://1.2.3', 'https://[::1]:8443', 'https://[::1]']) {
        expect(paths(origins([bad])), bad).toEqual(['backend.origins[0]']);
      }
    });

    it('refuse everything that is not an origin as a browser writes it', () => {
      const notOrigins = [
        'http://a.example',
        'a.example',
        'https://',
        'https://a.example/',
        'https://a.example/api',
        'https://a.example?x=1',
        'https://a.example#x',
        'https://user@a.example',
        'https://A.example',
        'https://a.example:443',
        'https://a.example:0',
        'https://a.example:65536',
        'https://*.example',
        'https://a.example ',
        'ftp://a.example',
      ];
      for (const bad of notOrigins) expect(paths(origins([bad])), bad).toEqual(['backend.origins[0]']);
    });

    it('refuse an origin twice', () => {
      expect(paths(origins(['https://a.example', 'https://a.example']))).toEqual(['backend.origins[1]']);
    });
  });
});

describe('capabilities', () => {
  it('names the ten a page may ask for', () => {
    expect([...CAPABILITIES]).toEqual(['haptic', 'link', 'map', 'miniapp', 'share', 'analytics', 'shell', 'backend', 'ads.rewarded', 'leaderboard']);
  });

  it('accept each one but backend, which has its own rule', () => {
    const rest = CAPABILITIES.filter((capability) => capability !== 'backend');
    expect(parseManifest(withBackend({ kind: 'none' }, [...rest])).capabilities).toEqual(rest);
  });

  it('accept leaderboard on its own, in either presentation, and keep it as written', () => {
    for (const base of [shellApp(), gameApp()]) {
      const manifest = edit(base, (m) => {
        m.capabilities = ['leaderboard'];
        m.backend = { kind: 'none' };
      });
      expect(parseManifest(manifest).capabilities).toEqual(['leaderboard']);
    }
  });

  it('do not take a misspelled leaderboard, naming the entry', () => {
    expect(paths(withBackend({ kind: 'none' }, ['leaderboards' as Capability]))).toEqual(['capabilities[0]']);
    expect(paths(withBackend({ kind: 'none' }, ['ads.rewarded', 'leaderBoard' as Capability]))).toEqual(['capabilities[1]']);
  });

  it('are required, and each must be known', () => {
    expect(paths(edit(shellApp(), (m) => delete m.capabilities))).toEqual(['capabilities']);
    expect(paths(edit(shellApp(), (m) => (m.capabilities = ['haptic', 'teleport'])))).toEqual(['capabilities[1]']);
    expect(paths(edit(shellApp(), (m) => (m.capabilities = 'haptic')))).toEqual(['capabilities']);
  });

  it('refuse a capability twice, naming the second', () => {
    expect(rejected(edit(shellApp(), (m) => (m.capabilities = ['share', 'haptic', 'share'])))).toEqual([
      { path: 'capabilities[2]', message: 'duplicate "share"' },
    ]);
  });

  it('backend goes with firebase and with nothing else', () => {
    const firebase = { kind: 'firebase', functions: ['submit'] };
    expect(() => parseManifest(withBackend(firebase, ['backend']))).not.toThrow();

    expect(messageAt(withBackend(firebase, []), 'capabilities')).toBe('must include "backend" when backend.kind is "firebase"');
    for (const backend of [{ kind: 'none' }, { kind: 'pages' }, { kind: 'http', origins: ['https://a.example'] }]) {
      expect(messageAt(withBackend(backend, ['backend']), 'capabilities')).toBe(
        `"backend" needs backend.kind "firebase", and backend.kind is "${backend.kind}"`,
      );
    }
  });

  it('ads.rewarded asks for no backend', () => {
    for (const backend of [{ kind: 'none' }, { kind: 'pages' }, { kind: 'http', origins: ['https://a.example'] }]) {
      expect(() => parseManifest(withBackend(backend, ['ads.rewarded']))).not.toThrow();
    }
    expect(() => parseManifest(withBackend({ kind: 'firebase', functions: ['a'] }, ['ads.rewarded', 'backend']))).not.toThrow();
  });
});

describe('id', () => {
  it('is ID_PATTERN, which the CLI and the registry share', () => {
    expect(ID_PATTERN).toEqual(/^[a-z0-9-]+$/);
  });

  it('takes lowercase letters, digits and hyphens', () => {
    for (const id of ['wave-run', 'a', '2026-festival']) expect(() => parseManifest(edit(shellApp(), (m) => (m.id = id)))).not.toThrow();
  });

  it('refuses anything else, naming id', () => {
    for (const bad of ['Wave', 'wave_run', 'wave run', '', 'wave.run', 3]) expect(paths(edit(shellApp(), (m) => (m.id = bad))), String(bad)).toEqual(['id']);
  });
});

describe('strictness', () => {
  it('a key this version does not know fails, wherever it sits', () => {
    const unknown: [Json, string][] = [
      [edit(shellApp(), (m) => (m.capabilites = [])), 'capabilites'],
      [edit(shellApp(), (m) => (m.shell.bra = 'top')), 'shell.bra'],
      [withBackend({ kind: 'none', extra: 1 }), 'backend.extra'],
      [edit(gameApp(), (m) => (m.extra = 1)), 'extra'],
      [edit(gameApp(), (m) => (m.backend.extra = 1)), 'backend.extra'],
    ];
    for (const [manifest, path] of unknown) {
      expect(paths(manifest), path).toEqual([path]);
      expect(messageAt(manifest, path)).toBe('is not a known key');
    }
  });

  it('accepts $schema, the editor link, and keeps it', () => {
    expect(parseManifest(edit(shellApp(), (m) => (m.$schema = 'https://example.com/x.json'))).$schema).toBe('https://example.com/x.json');
    expect(paths(edit(shellApp(), (m) => (m.$schema = 7)))).toEqual(['$schema']);
  });
});

describe('every problem, even beside one that hides it', () => {
  it('a repeated capability is reported beside an unknown one', () => {
    expect(rejected(edit(shellApp(), (m) => (m.capabilities = ['share', 'teleport', 'share']))).map((issue) => issue.path)).toEqual([
      'capabilities[1]',
      'capabilities[2]',
    ]);
  });

  it('the backend rule is checked when the backend has another problem', () => {
    const manifest = withBackend({ kind: 'firebase', functions: [] }, []);
    expect(paths(manifest).sort()).toEqual(['backend.functions', 'capabilities']);
    expect(messageAt(manifest, 'capabilities')).toBe('must include "backend" when backend.kind is "firebase"');
  });

  it('the backend rule waits when the kind is unknown or the capabilities are no list', () => {
    expect(paths(withBackend({ kind: 'grpc' }, ['backend']))).toEqual(['backend.kind']);
    expect(paths(edit(shellApp(), (m) => ((m.capabilities = 'backend'), (m.backend = { kind: 'none' }))))).toEqual(['capabilities']);
  });

  it('the shared fields are read when the presentation cannot pick a branch', () => {
    const manifest = edit(shellApp(), (m) => {
      m.presentation = 'widget';
      m.id = 'Wave Run';
      m.capabilities = ['backend'];
      delete m.backend;
    });
    expect(paths(manifest).sort()).toEqual(['backend', 'id', 'presentation']);
  });

  it('the backend rule is reported once when the presentation cannot pick a branch', () => {
    const manifest = edit(shellApp(), (m) => {
      m.presentation = 'widget';
      m.capabilities = ['backend'];
      m.backend = { kind: 'none' };
    });
    expect(paths(manifest).sort()).toEqual(['capabilities', 'presentation']);
  });

  it('a v2 manifest, the shell alone, reports what v3 adds, each field once', () => {
    expect(paths({ shell: shellApp().shell }).sort()).toEqual(['backend', 'capabilities', 'id', 'presentation']);
  });

  it('the shared fields are not reported twice when the presentation is known', () => {
    expect(paths(edit(shellApp(), (m) => (m.id = 'A')))).toEqual(['id']);
  });

  it('a key that is not an identifier is quoted in its path, on one line', () => {
    const odd = edit(shellApp(), (m) => {
      m['shell.bar'] = 1;
      m['two\nlines'] = 1;
    });
    expect(paths(odd)).toEqual(['["shell.bar"]', '["two\\nlines"]']);
    expect(() => parseManifest(odd)).toThrow(/^invalid manifest, 2 problems:\n {2}\["shell\.bar"\]: is not a known key\n {2}\["two\\nlines"\]: is not a known key$/);
  });
});

describe('the error', () => {
  const broken = edit(gameApp(), (m) => {
    m.id = 'Wave Run';
    m.capabilities = ['haptic', 'haptic'];
    m.backend = { kind: 'firebase', functions: ['submit'] };
    m.game = {};
    m.shell = {};
  });

  it('lists every issue, not the first', () => {
    expect(paths(broken).sort()).toEqual(
      [
        'id',
        'capabilities[1]',
        'capabilities',
        'game',
        'shell',
      ].sort(),
    );
  });

  it('names the path of each issue in its message, one line each', () => {
    let message = '';
    try {
      parseManifest(broken);
    } catch (error) {
      message = (error as Error).message;
    }
    const issues = rejected(broken);
    expect(message.split('\n')).toHaveLength(issues.length + 1);
    for (const { path, message: text } of issues) expect(message).toContain(`  ${path}: ${text}`);
  });

  it('is a typed Error that carries the issues', () => {
    const error = (() => {
      try {
        parseManifest({});
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ManifestError);
    expect((error as ManifestError).name).toBe('ManifestError');
    expect((error as ManifestError).issues.length).toBeGreaterThan(0);
  });

  it('counts its problems in the first line', () => {
    expect(() => parseManifest(edit(shellApp(), (m) => (m.id = 'A')))).toThrow(/^invalid manifest, 1 problem:\n {2}id: /);
    expect(() => parseManifest(edit(shellApp(), (m) => ((m.id = 'A'), (m.shell.bar = 'x'))))).toThrow(/^invalid manifest, 2 problems:\n {2}id: /);
  });

  it('names the root when the whole value is the problem', () => {
    for (const value of ['text', 3, null, undefined, [], true]) expect(paths(value), String(value)).toEqual(['(root)']);
  });

  it('never throws anything but a ManifestError, whatever the input', () => {
    const garbage: unknown[] = [
      {},
      { presentation: 'shell' },
      { presentation: 'shell', capabilities: 'x', backend: 1 },
      { presentation: 'game', capabilities: null, backend: null, game: [] },
      { presentation: 'game', capabilities: [1, 2], backend: { kind: 'firebase' }, game: 'x' },
      { presentation: 'shell', id: 'a', capabilities: ['backend'], backend: 'none', shell: null },
      { ...shellApp(), backend: undefined },
    ];
    for (const value of garbage) expect(() => parseManifest(value)).toThrow(ManifestError);
  });
});
