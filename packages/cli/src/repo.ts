/**
 * `check` over the repository: every package under `apps/`, and the deploy
 * entries against the folders (R4).
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkApp, type Finding } from './check.ts';
import { APPS_FOLDER, entryOf, loadConfig } from './config.ts';

export interface PackageReport {
  id: string;
  findings: Finding[];
}

export interface RepoCheckOptions {
  /** Only these ids. Every package when left out. */
  ids?: readonly string[];
}

export function checkRepo(root: string, { ids }: RepoCheckOptions = {}): PackageReport[] {
  const config = loadConfig(root);
  const out: PackageReport[] = [];
  const selected = (id: string) => ids === undefined || ids.includes(id);

  const targets = ids ?? listPackages(root);
  for (const id of targets) {
    if (!existsSync(join(root, APPS_FOLDER, id))) throw new Error(`${APPS_FOLDER}/${id} does not exist`);
  }
  for (const id of targets) {
    const entry = entryOf(config, id);
    const findings = checkApp({ id, dir: join(root, APPS_FOLDER, id), config: entry ?? null });
    if (!entry) findings.push({ rule: 'R4', level: 'error', message: 'not in deploy.config.json' });
    out.push({ id, findings });
  }

  for (const id of Object.keys(config.apps).filter(selected)) {
    if (!existsSync(join(root, APPS_FOLDER, id))) {
      out.push({ id, findings: [{ rule: 'R4', level: 'error', message: `deploy.config.json lists it but ${APPS_FOLDER}/${id} does not exist` }] });
    }
  }
  return out;
}

/** The package folders under `apps/`, sorted. A repository with no folder yet has none. */
export function listPackages(root: string): string[] {
  const folder = join(root, APPS_FOLDER);
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}
