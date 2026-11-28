import { readFileSync } from 'node:fs';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  CAPABILITIES,
  ID_PATTERN,
  ManifestError,
  parseManifest,
  type Capability,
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

const withGame = (change: (game: Json) => void) => edit(gameApp(), (m) => change(m.game));

describe('the examples', () => {
  it('parse unchanged: parsing adds, drops and rewrites nothing', () => {
    expect(parseManifest(shellApp())).toEqual(shellApp());
    expect(parseManifest(gameApp())).toEqual(gameApp());
  });

  it('keeps a Korean-only text as it is', () => {
    const game = parseManifest(withGame((g) => (g.title = { ko: '파도' })));
    expect(game.presentation === 'game' && game.game.title).toEqual({ ko: '파도' });
  });
});

describe('presentation', () => {
  it('a shell needs its shell block', () => {
    expect(paths(edit(shellApp(), (m) => delete m.shell))).toEqual(['shell']);
  });

  it('a shell refuses a game block', () => {
    const manifest = edit(shellApp(), (m) => (m.game = gameApp().game));
    expect(paths(manifest)).toEqual(['game']);
    expect(messageAt(manifest, 'game')).toBe('is not allowed when presentation is "shell"');
  });

  it('a game needs its game block', () => {
    expect(paths(edit(gameApp(), (m) => delete m.game))).toEqual(['game']);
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
  it('names the nine a page may ask for', () => {
    expect([...CAPABILITIES]).toEqual(['haptic', 'link', 'map', 'miniapp', 'share', 'analytics', 'shell', 'backend', 'ads.rewarded']);
  });

  it('accept each one but backend, which has its own rule', () => {
    const rest = CAPABILITIES.filter((capability) => capability !== 'backend');
    expect(parseManifest(withBackend({ kind: 'none' }, [...rest])).capabilities).toEqual(rest);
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

describe('game block', () => {
  it('needs each of its fields', () => {
    for (const key of ['title', 'emoji', 'background', 'scrim', 'palette', 'overlay', 'score', 'headline', 'pauses', 'keyboard', 'sound']) {
      expect(paths(withGame((g) => delete g[key])), key).toEqual([`game.${key}`]);
    }
  });

  it('leaves details out, and every optional text and legend', () => {
    const lean = withGame((g) => {
      for (const key of ['stageTitle', 'startPrompt', 'pauseCard', 'hint', 'controls']) delete g.overlay[key];
      delete g.headline.byHit;
      delete g.score.unit;
      delete g.palette.pauseSoftInk;
      delete g.palette.promptInk;
    });
    expect(() => parseManifest(lean)).not.toThrow();
  });

  it('takes a time score and details as subway-typing declares them', () => {
    const game = withGame((g) => {
      g.title = { ko: '캠퍼스 타이핑', en: 'Campus Typing', zh: '校园打字' };
      g.background = '#FFFFFF';
      g.scrim = 'rgba(0,0,0,0.4)';
      g.overlay = {
        anchor: 'belowChrome',
        offset: 56,
        height: 136,
        showBest: true,
        subtitle: { ko: '역 이름을 순서대로 치면 열차가 움직여요' },
        stageTitle: { ko: '혜화역에서 성균관대역까지' },
      };
      delete g.score.unit;
      g.score.order = 'asc';
      g.score.format = 'time_ms';
      g.details = [
        { stat: 'kpm', label: { ko: '평균 타수' }, value: { kind: 'template', text: { ko: '{0}타', en: '{0}' } } },
        { stat: 'accuracy', label: { ko: '정확도' }, value: { kind: 'template', text: { ko: '{0}%' } } },
      ];
      g.keyboard = true;
      g.pauses = false;
    });
    expect(() => parseManifest(game)).not.toThrow();
  });

  it('takes a reported rectangle, a hint and enum details as suika-game declares them', () => {
    const game = withGame((g) => {
      g.overlay = {
        anchor: 'reportedRect',
        showBest: true,
        subtitle: { ko: '같은 과일을 붙여 수박을 만들어요' },
        hint: { ko: '끌어서 위치를 정하고 손을 떼면 떨어져요' },
      };
      g.details = [
        { stat: 'biggestTier', label: { ko: '가장 큰 과일' }, value: { kind: 'enum', names: [{ ko: '은행알' }, { ko: '딸기' }] } },
        { stat: 'watermelons', label: { ko: '만든 수박' }, value: { kind: 'template', text: { ko: '{0}개' } }, hideIfZero: true },
      ];
    });
    expect(() => parseManifest(game)).not.toThrow();
  });

  describe('overlay', () => {
    const overlay = (change: (overlay: Json) => void) => withGame((g) => change(g.overlay));

    it('center and reportedRect carry no number', () => {
      for (const anchor of ['center', 'reportedRect']) {
        expect(() =>
          parseManifest(
            overlay((o) => {
              delete o.ratio;
              o.anchor = anchor;
            }),
          ),
        ).not.toThrow();
      }
    });

    it('topBand needs a ratio between 0 and 1, and refuses the numbers of belowChrome', () => {
      expect(paths(overlay((o) => delete o.ratio))).toEqual(['game.overlay.ratio']);
      for (const ratio of [0, 1, -0.1, 1.5, '0.58']) expect(paths(overlay((o) => (o.ratio = ratio))), String(ratio)).toEqual(['game.overlay.ratio']);
      expect(paths(overlay((o) => ((o.offset = 56), (o.height = 136))))).toEqual(['game.overlay.offset', 'game.overlay.height']);
    });

    it('belowChrome needs an offset and a height, and refuses a ratio', () => {
      const below = (change: (overlay: Json) => void) => overlay((o) => (delete o.ratio, Object.assign(o, { anchor: 'belowChrome', offset: 56, height: 136 }), change(o)));
      expect(() => parseManifest(below(() => {}))).not.toThrow();
      expect(() => parseManifest(below((o) => (o.offset = 0)))).not.toThrow();
      expect(paths(below((o) => delete o.offset))).toEqual(['game.overlay.offset']);
      expect(paths(below((o) => delete o.height))).toEqual(['game.overlay.height']);
      expect(paths(below((o) => (o.height = 0)))).toEqual(['game.overlay.height']);
      expect(paths(below((o) => (o.offset = -1)))).toEqual(['game.overlay.offset']);
      expect(paths(below((o) => (o.ratio = 0.5)))).toEqual(['game.overlay.ratio']);
    });

    it('center refuses every number', () => {
      const center = (change: (overlay: Json) => void) => overlay((o) => (delete o.ratio, (o.anchor = 'center'), change(o)));
      expect(paths(center((o) => ((o.ratio = 0.5), (o.offset = 1), (o.height = 1))))).toEqual([
        'game.overlay.ratio',
        'game.overlay.offset',
        'game.overlay.height',
      ]);
    });

    it('an unknown anchor names the four it knows', () => {
      expect(messageAt(overlay((o) => (o.anchor = 'bottom')), 'game.overlay.anchor')).toBe(
        'must be one of "center", "reportedRect", "topBand", "belowChrome"',
      );
    });

    it('needs showBest and a subtitle', () => {
      expect(paths(overlay((o) => (delete o.showBest, delete o.subtitle))).sort()).toEqual(['game.overlay.showBest', 'game.overlay.subtitle']);
    });

    it('takes at most four controls and at least one', () => {
      const control = { key: { ko: '탭' }, label: { ko: '점프' } };
      expect(() => parseManifest(overlay((o) => (o.controls = Array(4).fill(control))))).not.toThrow();
      expect(paths(overlay((o) => (o.controls = Array(5).fill(control))))).toEqual(['game.overlay.controls']);
      expect(paths(overlay((o) => (o.controls = [])))).toEqual(['game.overlay.controls']);
      expect(paths(overlay((o) => (o.controls = [{ key: { ko: '탭' } }])))).toEqual(['game.overlay.controls[0].label']);
    });
  });

  describe('localized text', () => {
    it('needs Korean', () => {
      expect(paths(withGame((g) => (g.title = { en: 'Green Wave' })))).toEqual(['game.title.ko']);
    });

    it('knows Korean, English and Chinese only', () => {
      expect(paths(withGame((g) => (g.title = { ko: '파도', fr: 'Vague' })))).toEqual(['game.title.fr']);
    });

    it('is never empty and never a bare string', () => {
      expect(paths(withGame((g) => (g.title = { ko: '' })))).toEqual(['game.title.ko']);
      expect(paths(withGame((g) => (g.title = { ko: '파도', en: '' })))).toEqual(['game.title.en']);
      expect(paths(withGame((g) => (g.title = '파도')))).toEqual(['game.title']);
    });

    it('keeps a leading space, which a unit needs', () => {
      const game = parseManifest(withGame((g) => (g.score.unit = { ko: '점', en: ' pts' })));
      expect(game.presentation === 'game' && game.game.score.unit?.en).toBe(' pts');
    });
  });

  describe('colours', () => {
    it('background is #RRGGBB, in either case', () => {
      expect(() => parseManifest(withGame((g) => (g.background = '#abcdef')))).not.toThrow();
      for (const bad of ['#abc', '#abcdefff', 'abcdef', 'rgba(0,0,0,1)', 'red']) {
        expect(paths(withGame((g) => (g.background = bad))), bad).toEqual(['game.background']);
      }
    });

    it('scrim and the palette take #RRGGBB or rgba(), with or without spaces', () => {
      for (const ok of ['#073E32', 'rgba(4,32,26,0.5)', 'rgba(255, 255, 255, 0.94)', 'rgba(0,0,0,1)', 'rgba(0,0,0,.5)', 'rgba(0, 0, 0, 0)']) {
        expect(() => parseManifest(withGame((g) => ((g.scrim = ok), (g.palette.ink = ok), (g.palette.softInk = ok), (g.palette.pauseFill = ok))))).not.toThrow();
      }
      for (const bad of ['rgb(1,2,3)', 'rgba(256,0,0,1)', 'rgba(0,0,0,1.5)', 'rgba(0,0,0)', 'rgba(-1,0,0,1)', '#12345', 'transparent']) {
        expect(paths(withGame((g) => (g.scrim = bad))), bad).toEqual(['game.scrim']);
      }
    });

    it('palette needs ink, softInk and pauseFill, and the other two are optional', () => {
      expect(paths(withGame((g) => ((g.palette = {}))))).toEqual(['game.palette.ink', 'game.palette.softInk', 'game.palette.pauseFill']);
    });
  });

  describe('score and headline', () => {
    it('score takes asc or desc and number or time_ms', () => {
      expect(paths(withGame((g) => ((g.score.order = 'up'), (g.score.format = 'float'))))).toEqual(['game.score.order', 'game.score.format']);
    });

    it('headline needs a default and takes a line per hit', () => {
      expect(paths(withGame((g) => delete g.headline.default))).toEqual(['game.headline.default']);
      expect(paths(withGame((g) => (g.headline.byHit.wave = { en: 'Wave' })))).toEqual(['game.headline.byHit.wave.ko']);
    });

    it('a hit is a letter, then up to 31 letters, digits, hyphens or underscores', () => {
      for (const hit of ['h'.repeat(32), 'big-wave', 'level_3', 'x1']) {
        expect(() => parseManifest(withGame((g) => (g.headline.byHit = { [hit]: { ko: '끝' } }))), hit).not.toThrow();
      }
      for (const hit of ['h'.repeat(33), '1st', '-a', 'a b', 'a.b', '']) {
        expect(paths(withGame((g) => (g.headline.byHit = { [hit]: { ko: '끝' } }))), hit).toHaveLength(1);
      }
    });

    it('a hit named __proto__ fails, where a plain record would drop it without a word', () => {
      const byHit = JSON.parse('{"__proto__": {"ko": "끝"}, "wave": {"ko": "끝"}}');
      expect(Object.hasOwn(byHit, '__proto__')).toBe(true);
      const manifest = withGame((g) => (g.headline.byHit = byHit));
      expect(rejected(manifest)).toEqual([{ path: 'game.headline.byHit.__proto__', message: 'is not a known key' }]);
    });
  });

  describe('details', () => {
    const rows = (details: unknown) => withGame((g) => (g.details = details));
    const row = (extra: Json = {}) => ({ stat: 'moves', label: { ko: '횟수' }, value: { kind: 'template', text: { ko: '{0}번' } }, ...extra });

    it('a template marks where the value goes in every language it has', () => {
      expect(() => parseManifest(rows([row({ value: { kind: 'template', text: { ko: '{0}번', en: '{0}x', zh: '{0}次' } } })]))).not.toThrow();
      expect(paths(rows([row({ value: { kind: 'template', text: { ko: '{0}번', en: 'times' } } })]))).toEqual(['game.details[0].value.text.en']);
      expect(paths(rows([row({ value: { kind: 'template', text: { ko: '번' } } })]))).toEqual(['game.details[0].value.text.ko']);
    });

    it('an enum lists at least one name', () => {
      expect(() => parseManifest(rows([row({ value: { kind: 'enum', names: [{ ko: '가' }] } })]))).not.toThrow();
      expect(paths(rows([row({ value: { kind: 'enum', names: [] } })]))).toEqual(['game.details[0].value.names']);
    });

    it('a value kind is template or enum', () => {
      expect(messageAt(rows([row({ value: { kind: 'plain' } })]), 'game.details[0].value.kind')).toBe('must be one of "template", "enum"');
    });

    it('a stat has the shape game.over allows', () => {
      for (const bad of ['', '1a', 'a-b', 'a_b', 'a'.repeat(25)]) expect(paths(rows([row({ stat: bad })])), bad).toEqual(['game.details[0].stat']);
      expect(() => parseManifest(rows([row({ stat: 'a'.repeat(24) })]))).not.toThrow();
    });

    it('takes at most eight rows, the most a result carries stats for', () => {
      expect(() => parseManifest(rows(Array(8).fill(row())))).not.toThrow();
      expect(paths(rows(Array(9).fill(row())))).toEqual(['game.details']);
    });

    it('hideIfZero is a boolean', () => {
      expect(() => parseManifest(rows([row({ hideIfZero: true })]))).not.toThrow();
      expect(paths(rows([row({ hideIfZero: 'yes' })]))).toEqual(['game.details[0].hideIfZero']);
    });
  });

  it('pauses, keyboard and sound are booleans', () => {
    expect(paths(withGame((g) => ((g.pauses = 1), (g.keyboard = 'no'), (g.sound = null))))).toEqual(['game.pauses', 'game.keyboard', 'game.sound']);
  });

  it('title and emoji are not empty', () => {
    expect(paths(withGame((g) => (g.emoji = '')))).toEqual(['game.emoji']);
    expect(paths(withGame((g) => (g.emoji = 'x'.repeat(17))))).toEqual(['game.emoji']);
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
      [withGame((g) => (g.palette.ink2 = '#000000')), 'game.palette.ink2'],
      [withGame((g) => (g.score.unit2 = { ko: '점' })), 'game.score.unit2'],
      [withGame((g) => (g.overlay.pauseCard.title = { ko: '멈춤' })), 'game.overlay.pauseCard.title'],
      [withGame((g) => (g.overlay.controls[0].icon = 'tap')), 'game.overlay.controls[0].icon'],
      [withGame((g) => (g.headline.extra = 1)), 'game.headline.extra'],
      [withGame((g) => (g.extra = 1)), 'game.extra'],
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
    m.game.score.order = 'up';
    m.game.palette.bogus = 1;
    m.shell = {};
  });

  it('lists every issue, not the first', () => {
    expect(paths(broken).sort()).toEqual(
      [
        'id',
        'capabilities[1]',
        'capabilities',
        'game.score.order',
        'game.palette.bogus',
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
