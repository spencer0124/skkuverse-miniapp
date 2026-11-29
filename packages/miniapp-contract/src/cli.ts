#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CONFIG_FILE, entryOf, findRoot, hostFor, loadConfig, namedRoot } from '@skkuverse/miniapp-cli/config';
import type { PageKind } from '@skkuverse/miniapp-cli/platform';
import { ManifestError, parseManifest } from '@skkuverse/miniapp/manifest';
import { judgeN1 } from './observe/n1.ts';
import { judgeN2, queryKeys } from './observe/n2.ts';
import { judgeN3 } from './observe/n3.ts';
import { backendOrigins, judgeN4, unjudgedFindings } from './observe/n4.ts';
import { judgeP1 } from './observe/p1.ts';
import { judgeP2 } from './observe/p2.ts';
import { CONTRACT_APPLIES, toJson, type ContractRule, type Finding } from './rules.ts';
import { serve } from './serve.ts';
import { BrowserMissingError, crawl, RunnerError, withSession, type Session, type Visit } from './session.ts';

const USAGE = `usage: miniapp-contract [<id>...] [--root <path>] [--json]
       miniapp-contract --dir <path> [--id <id>] [--json]
       miniapp-contract serve (<id> | --dir <path>) [--root <path>] [--port <n>]
       miniapp-contract install

  <id>...        judge every built package under apps/, or the ones named
  --root <path>  the folder that holds deploy.config.json; by default the
                 nearest one at or above the working directory
  --dir <path>   judge one built miniapp folder outside a repository
  --id <id>      its id, by default the folder's name
  --json         print the findings as one JSON array, as check --json does
  serve          serve a build with the production headers until stopped
  install        download the Chromium the runner drives

Build the packages first. Each package's manifest says whether it is a shell
page or a game, and the runner holds it to the rules the spec lists for that
presentation. Exits 0 when every package keeps them, 1 when one breaks a rule,
and 2 when the runner could not judge: a usage error, a package with no valid
manifest, a missing browser, a page that does not load, or a backend that cannot
be reached.`;

const require = createRequire(import.meta.url);

interface Target {
  id: string;
  dir: string;
  /** What the manifest says: the presentation picks the host the page runs against and the rules it is held to. */
  kind: PageKind;
  productionOrigin: string;
  operatorPaths: string[];
  queryParams: string[];
}

class UsageError extends RunnerError {}

/** The manifest `ship` and `check` read: the one in the source, which the build copies into `dist/`. */
const MANIFEST_FILE = join('public', 'skkuverse.json');

/** The presentation and backend the package's manifest declares. A package with no valid manifest is not judged: the runner cannot tell which rules apply. */
function kindOf(id: string, dir: string): PageKind {
  distOf({ id, dir });
  const file = join(dir, MANIFEST_FILE);
  if (!existsSync(file)) throw new UsageError(`${id} has no manifest: ${MANIFEST_FILE} does not exist`);
  try {
    const { presentation, backend } = parseManifest(JSON.parse(readFileSync(file, 'utf8')));
    return { presentation, backend };
  } catch (error) {
    if (error instanceof ManifestError || error instanceof SyntaxError) throw new UsageError(`${id}: ${file} does not parse: ${error.message}`);
    throw error;
  }
}

function repositoryTargets(root: string, ids: string[]): Target[] {
  const config = loadConfig(root);
  const folder = join(root, 'apps');
  const all = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
  return (ids.length > 0 ? ids : all).map((id) => {
    const entry = entryOf(config, id);
    if (!entry) throw new UsageError(`${id} is not under "apps" in ${CONFIG_FILE}`);
    const dir = join(folder, id);
    const kind = kindOf(id, dir);
    return {
      id,
      dir,
      kind,
      productionOrigin: `https://${hostFor(id, entry, kind.presentation)}`,
      operatorPaths: entry.operatorPaths ?? [],
      queryParams: entry.queryParams ?? [],
    };
  });
}

/** The repository `--root` names, or the nearest one above the working directory. */
function rootOf(root: string | undefined): string {
  try {
    return root === undefined ? findRoot(process.cwd()) : namedRoot(root);
  } catch (error) {
    throw new UsageError(`${(error as Error).message}, or --dir`);
  }
}

function folderTarget(dir: string, id = basename(resolve(dir))): Target {
  const kind = kindOf(id, resolve(dir));
  return { id, dir: resolve(dir), kind, productionOrigin: `https://${hostFor(id, undefined, kind.presentation)}`, operatorPaths: [], queryParams: [] };
}

function distOf({ id, dir }: Pick<Target, 'id' | 'dir'>): string {
  const dist = join(dir, 'dist');
  if (!existsSync(join(dist, 'index.html'))) throw new UsageError(`${id} is not built: ${join(dist, 'index.html')} does not exist`);
  return dist;
}

interface Judging {
  target: Target;
  session: Session;
  visits: Visit[];
  routes: string[];
  dist: string;
}

/** The observers behind each rule. N6 is N1 and N2 as the spec holds a game to them. */
const OBSERVERS: Record<ContractRule, (judging: Judging) => Finding[] | Promise<Finding[]>> = {
  N1: ({ visits }) => judgeN1(visits, 'N1'),
  N2: ({ target, session, dist }) => judgeQueryKeys(target, session, dist, 'N2'),
  N3: ({ target, session, routes }) => judgeN3(session, routes, target.operatorPaths),
  N4: ({ target, session }) => judgeN4(session.visits, backendOrigins(target.dir), target.productionOrigin),
  N6: async ({ target, session, visits, dist }) => [...judgeN1(visits, 'N6'), ...(await judgeQueryKeys(target, session, dist, 'N6'))],
  P1: ({ session }) => judgeP1(session.visits),
  P2: ({ visits }) => judgeP2(visits[0]),
};

async function judgeQueryKeys(target: Target, session: Session, dist: string, rule: 'N2' | 'N6'): Promise<Finding[]> {
  const keys = queryKeys(dist).filter((key) => !target.queryParams.includes(key));
  return [
    ...target.queryParams.map((key): Finding => ({
      rule,
      level: 'warn',
      message: `did not load / with the query key "${key}", because queryParams in ${CONFIG_FILE} lists it`,
    })),
    ...(await judgeN2(session, keys, rule)),
  ];
}

async function judge(target: Target): Promise<Finding[]> {
  const dist = distOf(target);
  const { presentation } = target.kind;
  const held = (Object.keys(CONTRACT_APPLIES) as ContractRule[]).filter((rule) => CONTRACT_APPLIES[rule] === 'both' || CONTRACT_APPLIES[rule] === presentation);
  return withSession(dist, target.kind, async (session) => {
    const { visits, routes } = await crawl(session);
    const findings: Finding[] = [];
    for (const rule of held) findings.push(...(await OBSERVERS[rule]({ target, session, visits, routes, dist })));
    return [...findings, ...unjudgedFindings(session.unjudged)];
  });
}

function playwrightVersion(): string {
  return (JSON.parse(readFileSync(require.resolve('playwright/package.json'), 'utf8')) as { version: string }).version;
}

/** Downloads the headless Chromium this package's Playwright drives, and nothing else. */
function install(): number {
  const cli = join(dirname(require.resolve('playwright/package.json')), 'cli.js');
  const result = spawnSync(process.execPath, [cli, 'install', '--only-shell', '--no-remove', 'chromium'], { stdio: 'inherit' });
  return result.status === 0 ? 0 : 2;
}

function print(id: string, findings: Finding[]): void {
  for (const f of findings) console.log(`${f.level === 'error' ? '✗' : '!'} ${id} ${f.rule} ${f.message}`);
  if (findings.every((f) => f.level !== 'error')) console.log(`✓ ${id}`);
}

/**
 * JSON on one line. `JSON.stringify` leaves U+0085, U+2028 and U+2029 as they
 * are, and a reader that splits on Unicode line breaks would cut a finding in two.
 */
const oneLine = (value: unknown) =>
  JSON.stringify(value).replace(/[\u0085\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Every finding of every package as one JSON array, a finding to a line: what `check --json` prints. */
function printJson(reports: { id: string; findings: Finding[] }[]): void {
  const found = reports.flatMap(({ id, findings }) => findings.map((finding) => toJson(id, finding)));
  console.log(found.length === 0 ? '[]' : `[\n${found.map((f) => `  ${oneLine(f)}`).join(',\n')}\n]`);
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      root: { type: 'string' },
      dir: { type: 'string' },
      id: { type: 'string' },
      port: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const [command, ...rest] = positionals;
  if (command === 'install') return install();

  const serving = command === 'serve';
  const ids = serving ? rest : positionals;
  if (values.dir !== undefined && ids.length > 0) throw new UsageError('pass either --dir or ids, not both');
  const targets =
    values.dir !== undefined ? [folderTarget(values.dir, values.id)] : repositoryTargets(rootOf(values.root), ids);

  if (serving) {
    if (targets.length !== 1) throw new UsageError('serve takes one miniapp: an id or --dir');
    const port = values.port === undefined ? 0 : Number(values.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UsageError(`--port must be a port number, not ${values.port}`);
    const { origin } = await serve(distOf(targets[0]!), targets[0]!.kind, port);
    console.log(`serving ${targets[0]!.id} at ${origin} with the production headers; Ctrl-C stops it`);
    return new Promise<number>(() => {});
  }

  if (targets.length === 0) {
    if (values.json) printJson([]);
    else console.log('no packages under apps/');
    return 0;
  }
  const reports: { id: string; findings: Finding[] }[] = [];
  for (const target of targets) {
    const findings = await judge(target);
    reports.push({ id: target.id, findings });
    if (!values.json) print(target.id, findings);
  }
  if (values.json) printJson(reports);
  return reports.some(({ findings }) => findings.some((f) => f.level === 'error')) ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof BrowserMissingError) {
    console.error(`miniapp-contract: Chromium for Playwright ${playwrightVersion()} is not installed. Install it with: npx miniapp-contract install`);
  } else {
    console.error(`miniapp-contract: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof UsageError || (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS')) console.error(USAGE);
  }
  process.exitCode = 2;
}
