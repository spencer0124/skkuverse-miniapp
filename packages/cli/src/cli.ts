#!/usr/bin/env node
/**
 * The miniapp CLI. It works on a repository of packages: the nearest folder at
 * or above the working directory that holds `deploy.config.json`, or the one
 * `--root` names. A `check --dir` of a package needs neither. `USAGE` lists the
 * commands. `check --dir` is for a package outside apps/, such as a club's
 * submission, and `ship` reads the presentation and the backend from the
 * package's manifest.
 */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkApp } from './check.ts';
import { findRoot, namedRoot } from './config.ts';
import { parseBackend, parsePresentation, scaffold } from './new.ts';
import { report, reportJson } from './report.ts';
import { checkRepo, type PackageReport } from './repo.ts';
import { ship } from './ship.ts';

const USAGE = `usage: miniapp-cli <command> [--root <path>]

  check [<id>...] [--json]                                 check every package under apps/, or the ones named
  check --dir <path> --id <id> [--json]                    check a package outside apps/
  new <id> --presentation game|shell [--backend firebase]  scaffold apps/<id> from the template of a presentation
  ship <id> [--preview]                                    build, check and deploy

check --json prints every finding as one JSON array on stdout, and errors on stderr.

The repository is the nearest folder at or above the working directory that
holds deploy.config.json, or the folder --root names.`;

function main(argv: string[]): number {
  const [command, ...rest] = argv;
  if (command === 'help' || argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      backend: { type: 'string' },
      dir: { type: 'string' },
      id: { type: 'string' },
      json: { type: 'boolean', default: false },
      preview: { type: 'boolean', default: false },
      presentation: { type: 'string' },
      root: { type: 'string' },
    },
  });
  const root = () => (values.root === undefined ? findRoot(process.cwd()) : namedRoot(values.root));
  if (values.json && (command === 'new' || command === 'ship')) throw new Error('--json is only for check');

  switch (command) {
    case 'check': {
      const reports: PackageReport[] = [];
      if (values.dir !== undefined) {
        if (values.id === undefined) throw new Error('--dir needs --id');
        reports.push({ id: values.id, findings: checkApp({ id: values.id, dir: resolve(values.dir), config: null }) });
      } else {
        reports.push(...checkRepo(root(), { ids: positionals.length > 0 ? positionals : undefined }));
      }
      const ok = values.json ? reportJson(reports) : reports.map(({ id, findings }) => report(id, findings)).every(Boolean);
      return ok ? 0 : 1;
    }
    case 'ship': {
      const [id] = positionals;
      if (id === undefined || positionals.length > 1) throw new Error('usage: ship <id> [--preview]');
      ship(root(), id, { preview: values.preview });
      return 0;
    }
    case 'new': {
      const [id] = positionals;
      if (id === undefined || positionals.length > 1) throw new Error('usage: new <id> --presentation game|shell [--backend firebase]');
      const presentation = parsePresentation(values.presentation);
      const dir = scaffold(root(), id, { presentation, backend: parseBackend(values.backend) });
      const prefix = presentation === 'shell' ? 'miniapp-' : 'game-';
      console.log(`created ${dir}`);
      console.log(`next: add "${id}" to deploy.config.json "apps" (project ${prefix}${id}), pnpm install, then ask the platform maintainers to register it`);
      return 0;
    }
    default:
      throw new Error(USAGE);
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
