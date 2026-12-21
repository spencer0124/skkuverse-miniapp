import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ID_PATTERN, type Presentation } from '@skkuverse/miniapp/manifest';
import { APPS_FOLDER } from './config.ts';

const PLACEHOLDER = /__ID__/g;

export const PRESENTATIONS: readonly Presentation[] = ['shell', 'game'];

export const BACKENDS = ['firebase'] as const;
export type ScaffoldBackend = (typeof BACKENDS)[number];

export const TEMPLATES_DIR = resolve(import.meta.dirname, '..', 'templates');

export interface ScaffoldOptions {
  presentation: Presentation;
  backend?: ScaffoldBackend;
}

export function parsePresentation(value: string | undefined): Presentation {
  if ((PRESENTATIONS as readonly (string | undefined)[]).includes(value)) return value as Presentation;
  throw new Error(`--presentation must be one of ${PRESENTATIONS.join(', ')}; got ${value === undefined ? 'nothing' : `"${value}"`}`);
}

export function parseBackend(value: string | undefined): ScaffoldBackend | undefined {
  if (value === undefined) return undefined;
  if ((BACKENDS as readonly string[]).includes(value)) return value as ScaffoldBackend;
  throw new Error(`--backend must be ${BACKENDS.join(' or ')}, or left out for none; got "${value}"`);
}

export function scaffold(root: string, id: string, { presentation, backend }: ScaffoldOptions): string {
  if (!ID_PATTERN.test(id)) throw new Error(`id "${id}" must match ${ID_PATTERN}`);
  const dir = join(root, APPS_FOLDER, id);
  if (existsSync(dir)) throw new Error(`${APPS_FOLDER}/${id} already exists`);
  cpSync(join(TEMPLATES_DIR, presentation), dir, { recursive: true });
  if (backend !== undefined) cpSync(join(TEMPLATES_DIR, backend, presentation), dir, { recursive: true });
  fill(dir, id);
  return dir;
}

function fill(dir: string, id: string): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      fill(path, id);
      continue;
    }
    const text = readFileSync(path, 'utf8');
    if (PLACEHOLDER.test(text)) writeFileSync(path, text.replace(PLACEHOLDER, id));
    PLACEHOLDER.lastIndex = 0;
  }
}
