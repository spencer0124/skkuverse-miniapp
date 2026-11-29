import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { parseManifest } from '@skkuverse/miniapp/manifest';
import { loadConfig } from '../src/config.ts';
import { parseBackend, parsePresentation, scaffold, TEMPLATES_DIR, type ScaffoldOptions } from '../src/new.ts';
import { checkRepo } from '../src/repo.ts';
import { SDK_VERSION } from './fixture.ts';

const scratch = mkdtempSync(join(tmpdir(), 'miniapp-cli-repo-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

function write(dir: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

/** A repository root with the given deploy config. */
function repo(config: unknown, files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(scratch, 'root-'));
  write(root, { 'deploy.config.json': JSON.stringify(config), ...files });
  return root;
}

/**
 * What `pnpm install` and `vite build` leave in a scaffolded package: the SDK
 * the catalog installs, the page with its module script (and a game's
 * stylesheet) emitted as hashed files under assets/, and `public/` copied to
 * `dist/`.
 */
function installAndBuild(dir: string): void {
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
    .replace(/<script type="module" src="\/src\/main\.tsx?"><\/script>/, '')
    .replace('</head>', '  <script type="module" crossorigin src="/assets/index-B2x9QfLm.js"></script>\n    <link rel="stylesheet" crossorigin href="/assets/index-Cq1pZ0aA.css">\n  </head>');
  write(dir, {
    'node_modules/@skkuverse/miniapp/package.json': JSON.stringify({ version: SDK_VERSION }),
    'dist/index.html': html,
    'dist/skkuverse.json': readFileSync(join(dir, 'public', 'skkuverse.json'), 'utf8'),
    'dist/assets/index-B2x9QfLm.js': '',
    'dist/assets/index-Cq1pZ0aA.css': '',
  });
}

const COMBINATIONS: ScaffoldOptions[] = [
  { presentation: 'shell' },
  { presentation: 'shell', backend: 'firebase' },
  { presentation: 'game' },
  { presentation: 'game', backend: 'firebase' },
];
const name = ({ presentation, backend }: ScaffoldOptions) => `${presentation}${backend ? ` with a ${backend} backend` : ''}`;

describe('new', () => {
  for (const options of COMBINATIONS) {
    describe(`a ${name(options)}`, () => {
      const root = repo({ apps: {} });
      const dir = scaffold(root, 'ginkgo-catch', options);
      const manifest = parseManifest(JSON.parse(readFileSync(join(dir, 'public', 'skkuverse.json'), 'utf8')));

      it('is written to apps/<id> with the id filled in everywhere', () => {
        assert.equal(dir, join(root, 'apps', 'ginkgo-catch'));
        const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => file.includes('.'));
        for (const file of files) assert.ok(!readFileSync(join(dir, file), 'utf8').includes('__ID__'), file);
        assert.equal(manifest.id, 'ginkgo-catch');
      });

      it('has a manifest that says what it is', () => {
        assert.equal(manifest.presentation, options.presentation);
        assert.equal(manifest.backend.kind, options.backend ?? 'none');
        assert.equal(manifest.capabilities.includes('backend'), options.backend === 'firebase');
      });

      it('has tests, and takes every dependency from the catalog', () => {
        const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        assert.equal(pkg.scripts.test, 'vitest run');
        for (const version of Object.values({ ...pkg.dependencies, ...pkg.devDependencies })) assert.equal(version, 'catalog:');
        assert.equal(pkg.dependencies.react === undefined, options.presentation === 'game');
        const tests = readdirSync(join(dir, 'test'));
        assert.ok(tests.includes('manifest.test.ts'), tests.join());
      });

      it('passes check once it is installed and built', () => {
        const config = { apps: { 'ginkgo-catch': { project: `${options.presentation === 'shell' ? 'miniapp' : 'game'}-ginkgo-catch` } } };
        const checked = repo(config);
        cpSync(dir, join(checked, 'apps', 'ginkgo-catch'), { recursive: true });
        installAndBuild(join(checked, 'apps', 'ginkgo-catch'));
        assert.deepEqual(checkRepo(checked), [{ id: 'ginkgo-catch', findings: [] }]);
      });
    });
  }

  it('writes a firebase backend over the base template, and nothing else', () => {
    const files = (options: ScaffoldOptions) => readdirSync(scaffold(repo({ apps: {} }), 'a', options), { recursive: true, encoding: 'utf8' }).sort();
    for (const presentation of ['shell', 'game'] as const) {
      assert.deepEqual(files({ presentation, backend: 'firebase' }), files({ presentation }));
    }
    assert.match(readFileSync(join(scaffold(repo({ apps: {} }), 'a', { presentation: 'game', backend: 'firebase' }), 'src', 'report.ts'), 'utf8'), /Backend\.call\('submit'/);
    assert.doesNotMatch(readFileSync(join(scaffold(repo({ apps: {} }), 'a', { presentation: 'game' }), 'src', 'report.ts'), 'utf8'), /Backend/);
  });

  it('ships a template for each presentation and an overlay for each backend', () => {
    assert.deepEqual(readdirSync(TEMPLATES_DIR).sort(), ['firebase', 'game', 'shell']);
    assert.deepEqual(readdirSync(join(TEMPLATES_DIR, 'firebase')).sort(), ['game', 'shell']);
  });

  it('refuses an id that exists or does not match the pattern', () => {
    const root = repo({ apps: {} }, { 'apps/timetable/package.json': '{}' });
    assert.throws(() => scaffold(root, 'timetable', { presentation: 'shell' }), /apps\/timetable already exists/);
    assert.throws(() => scaffold(root, 'Bad_Id', { presentation: 'shell' }), /must match/);
  });

  it('reads the presentation and the backend a user typed', () => {
    assert.equal(parsePresentation('game'), 'game');
    assert.equal(parseBackend('firebase'), 'firebase');
    assert.equal(parseBackend(undefined), undefined);
    assert.throws(() => parsePresentation(undefined), /--presentation must be one of shell, game; got nothing/);
    assert.throws(() => parsePresentation('app'), /got "app"/);
    assert.throws(() => parseBackend('pages'), /--backend must be firebase, or left out for none; got "pages"/);
  });
});

describe('checkRepo', () => {
  it('checks every package under apps/, whatever its presentation', () => {
    const root = repo({ apps: { timetable: { project: 'miniapp-timetable' }, apple: { project: 'game-apple' } } });
    for (const [id, presentation] of [['timetable', 'shell'], ['apple', 'game']] as const) {
      installAndBuild(scaffold(root, id, { presentation }));
    }
    assert.deepEqual(checkRepo(root), [
      { id: 'apple', findings: [] },
      { id: 'timetable', findings: [] },
    ]);
  });

  it('M1: reports a manifest it cannot read and goes on to the next package', () => {
    const root = repo({ apps: { apple: { project: 'game-apple' }, banana: { project: 'game-banana' } } });
    for (const id of ['apple', 'banana']) installAndBuild(scaffold(root, id, { presentation: 'game' }));
    write(join(root, 'apps', 'apple'), { 'public/skkuverse.json': '{' });
    const byId = Object.fromEntries(checkRepo(root).map((r) => [r.id, r.findings.map((f) => f.rule)]));
    assert.ok(byId.apple!.includes('M1'), JSON.stringify(byId));
    assert.deepEqual(byId.banana, []);
  });

  it('R4: a package needs an entry, and every entry needs its folder', () => {
    const root = repo({ apps: { ghost: { project: 'miniapp-ghost' } } });
    installAndBuild(scaffold(root, 'apple', { presentation: 'game' }));
    const byId = Object.fromEntries(checkRepo(root).map((r) => [r.id, r.findings.filter((f) => f.level === 'error').map((f) => `${f.rule} ${f.message}`)]));
    assert.deepEqual(byId, {
      apple: ['R4 not in deploy.config.json'],
      ghost: ['R4 deploy.config.json lists it but apps/ghost does not exist'],
    });
  });

  it('checks the ids it is given, and is not failed by another entry with no folder', () => {
    const root = repo({ apps: { ghost: { project: 'miniapp-ghost' }, apple: { project: 'game-apple' } } });
    installAndBuild(scaffold(root, 'apple', { presentation: 'game' }));
    assert.deepEqual(checkRepo(root, { ids: ['apple'] }), [{ id: 'apple', findings: [] }]);
    assert.deepEqual(checkRepo(root).map((r) => r.id), ['apple', 'ghost']);
    assert.throws(() => checkRepo(root, { ids: ['nope'] }), /apps\/nope does not exist/);
  });

  it('reads a deploy config with no packages as none', () => {
    const root = repo({ apps: {} });
    assert.deepEqual(loadConfig(root).apps, {});
    assert.deepEqual(checkRepo(root), []);
  });
});
