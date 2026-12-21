import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkApp, type Finding } from './check.ts';
import { APPS_FOLDER, entryOf, loadConfig } from './config.ts';

export interface PackageReport {
  id: string;
  findings: Finding[];
}

export interface RepoCheckOptions {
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
    const findings = checkApp({ id, dir: join(root, APPS_FOLDER, id), config: entry ?? 'unregistered' });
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

export function listPackages(root: string): string[] {
  const folder = join(root, APPS_FOLDER);
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}
