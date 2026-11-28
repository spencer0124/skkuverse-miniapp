/**
 * Build, check and deploy one miniapp or game: the only way a package reaches
 * its host.
 *
 * Production deploys come from a clean `main` that matches `origin/main`, so
 * every production deployment is a commit anyone can check out. A preview
 * deploys whatever is in the tree and says so (`--commit-dirty`).
 *
 * The deploy runs from a staging copy of `dist/` with the platform's
 * `_headers` and `_redirects` written in. The host, the headers and where the
 * deploy runs from follow from the package's manifest: its `presentation` and
 * its `backend`. Wrangler uploads a `functions/` directory from its working
 * directory, not from the uploaded folder, so a static package deploys from an
 * empty temp directory and only a package whose backend is `pages` (B1)
 * deploys from its own package directory.
 */
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Backend, Presentation } from '@skkuverse/miniapp/manifest';
import { checkApp } from './check.ts';
import { APPS_FOLDER, entryOf, hostFor, loadConfig, type AppConfig } from './config.ts';
import { readManifest } from './manifest.ts';
import { platformFiles } from './platform.ts';
import { report } from './report.ts';

export interface ShipOptions {
  preview: boolean;
}

/** Everything `ship` decides from the id and the repository, before it runs anything. */
export interface DeployPlan {
  id: string;
  /** What the manifest says: which bar the app draws, and the backend whose origins the headers allow. */
  presentation: Presentation;
  backend: Backend;
  /** The package directory. */
  dir: string;
  /** The `pnpm --filter` selector that builds it. */
  filter: string;
  config: AppConfig;
  host: string;
  /** The platform files written into the staged site. */
  files: Readonly<Record<string, string>>;
  /** Whether wrangler runs from the package (a `pages` backend, B1) or from the empty staging directory. */
  cwd: 'package' | 'stage';
}

/** Reads the package's manifest and `deploy.config.json` and decides everything `ship` does from them. */
export function planDeploy(root: string, id: string): DeployPlan {
  const entry = entryOf(loadConfig(root), id);
  if (!entry) throw new Error(`${id} is not in deploy.config.json`);
  const dir = join(root, APPS_FOLDER, id);
  const read = readManifest(dir);
  if (read.status === 'missing') throw new Error(`${APPS_FOLDER}/${id} has no manifest`);
  if (read.status === 'invalid') throw new Error(`${id} has a manifest that does not parse:\n${read.problems.map((problem) => `  ${problem}`).join('\n')}`);
  const { presentation, backend } = read.manifest;
  return {
    id,
    presentation,
    backend,
    dir,
    filter: `./${APPS_FOLDER}/${id}`,
    config: entry,
    host: hostFor(id, entry, presentation),
    files: platformFiles({ presentation, backend }),
    cwd: backend.kind === 'pages' ? 'package' : 'stage',
  };
}

/** Copies `dist/` to `site` and writes the platform files in. */
export function stageSite(dist: string, site: string, files: DeployPlan['files']): void {
  cpSync(dist, site, { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(site, name), content);
}

export function ship(root: string, id: string, { preview }: ShipOptions): void {
  const plan = planDeploy(root, id);
  const { dir, config } = plan;

  const branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const dirty = git(root, ['status', '--porcelain']) !== '';
  if (!preview) {
    if (branch !== 'main') throw new Error(`production deploys from main; this is ${branch}`);
    if (dirty) throw new Error('production deploys from a clean tree; commit or stash first');
    run('git', ['fetch', '--quiet', 'origin', 'main'], { cwd: root });
    const head = git(root, ['rev-parse', 'HEAD']);
    const remote = git(root, ['rev-parse', 'origin/main']);
    if (head !== remote) throw new Error('main does not match origin/main; push or pull first');
  }

  run('pnpm', ['--filter', plan.filter, 'run', 'build'], { cwd: root });
  const findings = checkApp({ id, dir, config });
  if (!report(id, findings)) throw new Error(`${id} does not pass the check`);

  const stage = mkdtempSync(join(tmpdir(), `skkuverse-mini-${id}-`));
  try {
    const site = join(stage, 'site');
    stageSite(join(dir, 'dist'), site, plan.files);

    const target = preview ? 'preview' : 'main';
    run(
      join(root, 'node_modules', '.bin', 'wrangler'),
      [
        'pages', 'deploy', site,
        '--project-name', config.project,
        '--branch', target,
        '--commit-hash', git(root, ['rev-parse', 'HEAD']),
        '--commit-message', git(root, ['log', '-1', '--format=%s']),
        `--commit-dirty=${dirty}`,
      ],
      { cwd: plan.cwd === 'package' ? dir : stage },
    );
    console.log(
      preview
        ? `\n${id}: preview deployed to https://preview.${config.project}.pages.dev`
        : `\n${id}: deployed to https://${plan.host}`,
    );
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function run(command: string, args: string[], options: SpawnSyncOptions): void {
  const result = spawnSync(command, args, { ...options, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(' ')} exited with ${result.status}`);
}
