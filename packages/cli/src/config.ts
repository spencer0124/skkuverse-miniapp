import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Presentation } from '@skkuverse/miniapp/manifest';

/** The one folder a repository keeps its packages in. The manifest says what each one is. */
export const APPS_FOLDER = 'apps';

const HOST_SUFFIX: Record<Presentation, string> = { shell: 'mini.skkuverse.com', game: 'game.skkuverse.com' };

/** The prefix of a Pages project, so no package deploys over one of the other presentation (spec R4). */
export const PROJECT_PREFIX: Record<Presentation, string> = { shell: 'miniapp-', game: 'game-' };

/** One package's line in `deploy.config.json`. */
export interface AppConfig {
  /** The Cloudflare Pages project `ship` deploys to (`miniapp-<id>` for a shell page, `game-<id>` for a game). */
  project: string;
  /** Set only for an exception to the presentation's host rule (spec R4). */
  host?: string;
  /** Why the host is an exception. Required with `host`. */
  hostReason?: string;
  /** Operator pages, such as `/admin`, that `miniapp-contract` does not hold to N3, each with every route under it. */
  operatorPaths?: string[];
  /** Query keys that are part of the miniapp, such as a deep link to a tab, that `miniapp-contract` does not hold to N2. */
  queryParams?: string[];
}

export interface DeployConfig {
  apps: Record<string, AppConfig>;
}

export const CONFIG_FILE = 'deploy.config.json';

export function hostFor(id: string, entry: AppConfig | undefined, presentation: Presentation): string {
  return entry?.host ?? `${id}.${HOST_SUFFIX[presentation]}`;
}

/** The repository a command runs in: the nearest folder at or above `start` that holds `deploy.config.json`. */
export function findRoot(start: string): string {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, CONFIG_FILE))) return dir;
    if (dirname(dir) === dir) throw new Error(`no ${CONFIG_FILE} in ${resolve(start)} or above; run inside the repository or pass --root`);
  }
}

/** The repository `--root` names, which must hold `deploy.config.json` as one `findRoot` finds does. */
export function namedRoot(path: string): string {
  const dir = resolve(path);
  if (!existsSync(join(dir, CONFIG_FILE))) throw new Error(`no ${CONFIG_FILE} in ${dir}; --root must name the folder that holds it`);
  return dir;
}

const OPERATOR_PATH = /^\/[^/?#\s][^?#\s]*$/;

function operatorPathProblem(path: string): string | undefined {
  if (!OPERATOR_PATH.test(path)) return 'must start with / and name at least one segment, such as "/admin"';
  if (path.includes('*')) return 'holds *, but each path is matched as written, not as a pattern';
  const read = new URL(path, 'http://localhost').pathname;
  if (read !== path) return `never matches a route, because a browser reads it as "${read}"`;
  return undefined;
}

declare const operatorPathBrand: unique symbol;

/** A path `operatorPaths` may list: it starts with `/` and names at least one segment, so no route is under it by accident. */
export type OperatorPath = string & { readonly [operatorPathBrand]: true };

/** `path` as an operator path, or an error that says why it is not one. `loadConfig` holds every `operatorPaths` entry to the same rule. */
export function toOperatorPath(path: string): OperatorPath {
  const problem = operatorPathProblem(path);
  if (problem) throw new Error(`"${path}" ${problem}`);
  return path as OperatorPath;
}

function stringList(entry: AppConfig, field: 'operatorPaths' | 'queryParams', where: string): void {
  const value: unknown = entry[field];
  if (value === undefined) return;
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) throw new Error(`${CONFIG_FILE}: ${where}.${field} must be a list of strings`);
  for (const item of value) {
    const problem = field === 'operatorPaths' ? operatorPathProblem(item) : undefined;
    if (problem) throw new Error(`${CONFIG_FILE}: ${where}.operatorPaths: "${item}" ${problem}`);
    if (field === 'queryParams' && item === '') throw new Error(`${CONFIG_FILE}: ${where}.queryParams: a query key cannot be empty`);
  }
}

export function loadConfig(root: string): DeployConfig {
  const raw: unknown = JSON.parse(readFileSync(join(root, CONFIG_FILE), 'utf8'));
  if (typeof raw !== 'object' || raw === null || !('apps' in raw)) {
    throw new Error(`${CONFIG_FILE}: expected an object with "apps"`);
  }
  if ('games' in raw) throw new Error(`${CONFIG_FILE}: "games" is gone. Move each game into "apps" and under ${APPS_FOLDER}/; its manifest says presentation "game"`);
  const { apps } = raw as { apps: unknown };
  if (typeof apps !== 'object' || apps === null || Array.isArray(apps)) {
    throw new Error(`${CONFIG_FILE}: "apps" must be an object`);
  }
  const deployedBy = new Map<string, string>();
  for (const [id, entry] of Object.entries(apps)) {
    const where = `apps.${id}`;
    const project: unknown = (entry as Partial<AppConfig> | null)?.project;
    if (typeof project !== 'string') throw new Error(`${CONFIG_FILE}: ${where} has no "project"`);
    if ('backend' in entry) throw new Error(`${CONFIG_FILE}: ${where}.backend is gone. Set backend.kind "pages" in public/skkuverse.json`);
    const other = deployedBy.get(project);
    if (other !== undefined) throw new Error(`${CONFIG_FILE}: ${where} deploys to "${project}", which ${other} deploys to`);
    deployedBy.set(project, where);
    stringList(entry as AppConfig, 'operatorPaths', where);
    stringList(entry as AppConfig, 'queryParams', where);
  }
  return { apps: apps as Record<string, AppConfig> };
}

/** The entry for `id`, never a property every object inherits, such as `constructor`. */
export function entryOf(config: DeployConfig, id: string): AppConfig | undefined {
  return Object.hasOwn(config.apps, id) ? config.apps[id] : undefined;
}
