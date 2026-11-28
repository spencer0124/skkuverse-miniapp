import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import {
  CONTENT_SECURITY_POLICY,
  GAME_CONTENT_SECURITY_POLICY,
  GAME_HEADERS_FILE,
  HEADERS_FILE,
  REDIRECTS_FILE,
  platformFiles,
  type PageKind,
} from '../src/platform.ts';
import { planDeploy, ship, stageSite } from '../src/ship.ts';
import { gameManifest, shellManifest } from './fixture.ts';

/**
 * `git rebase -x` and git hooks export GIT_DIR and its kin, and every git this
 * file starts, the tests' own and the one inside `ship`, would act on that
 * repository instead of the throwaway one. The variables go, for this process only.
 */
for (const name of Object.keys(process.env)) if (name.startsWith('GIT_')) delete process.env[name];

const scratch = mkdtempSync(join(tmpdir(), 'miniapp-cli-ship-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

function write(dir: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

/** A repository root holding its deploy config and each package's manifest: planning reads nothing else. */
function repo(config: unknown, manifests: Record<string, object> = {}): string {
  const root = mkdtempSync(join(scratch, 'root-'));
  write(root, { 'deploy.config.json': JSON.stringify(config) });
  for (const [id, manifest] of Object.entries(manifests)) write(root, { [`apps/${id}/public/skkuverse.json`]: JSON.stringify(manifest) });
  return root;
}

const NONE = { kind: 'none' } as const;
const shell = (backend: PageKind['backend'] = NONE): PageKind => ({ presentation: 'shell', backend });
const game = (backend: PageKind['backend'] = NONE): PageKind => ({ presentation: 'game', backend });

describe('ship', () => {
  // The headers as they were when a package was a miniapp or a game by its folder:
  // a change here changes every deployed package that keeps its presentation.
  const APP_HEADERS = `/*
  Content-Security-Policy: script-src 'self'; object-src 'none'; base-uri 'self'

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;
  const GAME_HEADERS = `/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'self'

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;
  const REDIRECTS = '/*    /index.html   200\n';

  it('writes the shell headers and the game headers unchanged', () => {
    assert.equal(HEADERS_FILE, APP_HEADERS);
    assert.equal(GAME_HEADERS_FILE, GAME_HEADERS);
    assert.equal(REDIRECTS_FILE, REDIRECTS);
  });

  it('derives the same files from the manifest for every backend that opens no origin', () => {
    const backends: PageKind['backend'][] = [NONE, { kind: 'pages' }, { kind: 'firebase', functions: ['submit'] }];
    for (const backend of backends) {
      assert.deepEqual(platformFiles(shell(backend)), { _headers: APP_HEADERS, _redirects: REDIRECTS }, backend.kind);
      assert.deepEqual(platformFiles(game(backend)), { _headers: GAME_HEADERS, _redirects: REDIRECTS }, backend.kind);
    }
  });

  it('opens the origins of an http backend to a game, which a shell page never needed', () => {
    const http: PageKind['backend'] = { kind: 'http', origins: ['https://api.example.com', 'https://api.example.com:8443'] };
    assert.match(platformFiles(game(http))._headers, /connect-src 'self' https:\/\/api\.example\.com https:\/\/api\.example\.com:8443; img-src/);
    assert.equal(platformFiles(game(http))._headers.replace(/connect-src [^;]*;/, "connect-src 'self';"), GAME_HEADERS);
    assert.equal(platformFiles(shell(http))._headers, APP_HEADERS);
  });

  it('closes frames for a game only', () => {
    assert.match(GAME_CONTENT_SECURITY_POLICY, /(?:^|; )frame-src 'none'(?:;|$)/);
    assert.doesNotMatch(CONTENT_SECURITY_POLICY, /frame-src/);
  });

  it('plans a shell page as before: its host, its headers, and its own folder for a pages backend', () => {
    const root = repo(
      { apps: { inja: { project: 'miniapp-inja' }, mukja: { project: 'miniapp-mukja' } } },
      { inja: { ...shellManifest('inja'), backend: { kind: 'pages' } }, mukja: shellManifest('mukja') },
    );
    const inja = planDeploy(root, 'inja');
    assert.equal(inja.presentation, 'shell');
    assert.equal(inja.dir, join(root, 'apps', 'inja'));
    assert.equal(inja.filter, './apps/inja');
    assert.equal(inja.config.project, 'miniapp-inja');
    assert.equal(inja.host, 'inja.mini.skkuverse.com');
    assert.equal(inja.cwd, 'package');
    assert.equal(inja.files._headers, APP_HEADERS);
    assert.equal(planDeploy(root, 'mukja').cwd, 'stage');
  });

  it('plans a game onto game-<id> at <id>.game.skkuverse.com with the game headers, from the staging folder unless its backend is pages', () => {
    const root = repo(
      { apps: { apple: { project: 'game-apple' }, pear: { project: 'game-pear' } } },
      { apple: gameManifest('apple'), pear: { ...gameManifest('pear'), backend: { kind: 'pages' } } },
    );
    const plan = planDeploy(root, 'apple');
    assert.equal(plan.presentation, 'game');
    assert.equal(plan.dir, join(root, 'apps', 'apple'));
    assert.equal(plan.filter, './apps/apple');
    assert.equal(plan.config.project, 'game-apple');
    assert.equal(plan.host, 'apple.game.skkuverse.com');
    assert.equal(plan.cwd, 'stage');
    assert.equal(plan.files._headers, GAME_HEADERS);
    assert.equal(planDeploy(root, 'pear').cwd, 'package');
  });

  it('keeps the host an entry names for either presentation', () => {
    const root = repo({ apps: { eskara: { project: 'miniapp-eskara', host: 'eskara.example' } } }, { eskara: shellManifest('eskara') });
    assert.equal(planDeploy(root, 'eskara').host, 'eskara.example');
  });

  it('refuses an id the file does not list, and a package whose manifest is missing or does not parse', () => {
    const root = repo({ apps: { x: { project: 'miniapp-x' }, y: { project: 'miniapp-y' } } }, { y: { id: 'y' } });
    assert.throws(() => planDeploy(root, 'z'), /not in deploy\.config\.json/);
    assert.throws(() => planDeploy(root, 'x'), /apps\/x has no manifest/);
    assert.throws(() => planDeploy(root, 'y'), /y has a manifest that does not parse:\n {2}public\/skkuverse\.json: /);
  });

  it('plans an id that names a property every object inherits', () => {
    const root = repo({ apps: { constructor: { project: 'miniapp-constructor' } } }, { constructor: shellManifest('constructor') });
    assert.equal(planDeploy(root, 'constructor').presentation, 'shell');
    assert.throws(() => planDeploy(root, 'toString'), /not in deploy\.config\.json/);
  });

  it('stages the build with the platform files written byte for byte', () => {
    for (const page of [shell(), game()]) {
      const dist = join(mkdtempSync(join(scratch, 'dist-')), 'dist');
      write(dist, { 'index.html': '<!doctype html>', 'assets/index-AbCd1234.js': 'x' });
      const site = join(mkdtempSync(join(scratch, 'stage-')), 'site');
      stageSite(dist, site, platformFiles(page));
      assert.equal(readFileSync(join(site, '_headers'), 'utf8'), page.presentation === 'shell' ? APP_HEADERS : GAME_HEADERS);
      assert.equal(readFileSync(join(site, '_redirects'), 'utf8'), REDIRECTS);
      assert.equal(readFileSync(join(site, 'assets', 'index-AbCd1234.js'), 'utf8'), 'x');
      assert.ok(!existsSync(join(dist, '_headers')));
    }
  });

  describe('the production guard', () => {
    /**
     * A git repository on `main` holding one registered miniapp, with stand-ins
     * for pnpm and wrangler that only leave a mark: a refusal must come before
     * either runs, so nothing builds and nothing reaches Cloudflare.
     */
    function shipRepo(branch = 'main'): { root: string; marks: string } {
      const root = repo({ apps: { mukja: { project: 'miniapp-mukja' } } }, { mukja: shellManifest('mukja') });
      const marks = join(root, '.marks');
      const stub = `#!/bin/sh\necho "$0 $*" >> "${marks}"\n`;
      write(root, { '.gitignore': 'node_modules/\n.bin/\n.marks\n', 'node_modules/.bin/wrangler': stub, '.bin/pnpm': stub });
      chmodSync(join(root, 'node_modules', '.bin', 'wrangler'), 0o755);
      chmodSync(join(root, '.bin', 'pnpm'), 0o755);
      const git = (...args: string[]) => {
        const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
      };
      git('init', '--quiet', '--initial-branch', branch);
      git('add', '.');
      git('commit', '--quiet', '-m', 'init');
      return { root, marks };
    }

    function withStubPath<T>(root: string, fn: () => T): T {
      const path = process.env.PATH;
      process.env.PATH = `${join(root, '.bin')}${delimiter}${path ?? ''}`;
      try {
        return fn();
      } finally {
        process.env.PATH = path;
      }
    }

    it('refuses a production deploy from a dirty tree, before building or calling Cloudflare', () => {
      const { root, marks } = shipRepo();
      write(root, { 'apps/mukja/src/main.tsx': 'uncommitted' });
      withStubPath(root, () => {
        assert.throws(() => ship(root, 'mukja', { preview: false }), /production deploys from a clean tree/);
      });
      assert.ok(!existsSync(marks), existsSync(marks) ? readFileSync(marks, 'utf8') : '');
    });

    it('refuses a production deploy from a branch other than main, before anything runs', () => {
      const { root, marks } = shipRepo('dev');
      withStubPath(root, () => {
        assert.throws(() => ship(root, 'mukja', { preview: false }), /production deploys from main; this is dev/);
      });
      assert.ok(!existsSync(marks));
    });
  });
});
