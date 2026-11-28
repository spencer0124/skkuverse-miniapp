import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Each published entry promises what it does not pull in: `./protocol`,
// `./game`, `./game/ui`, `./testing`, `./testing/firebase` and `.` have no dependencies at all, `./manifest`
// imports `zod` and nothing else, and `./react` must work without
// `@skkuverse/ui` installed. Each is checked on the source import graph, which
// is what the bundler follows.

const src = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const IMPORT = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

function resolveLocal(from: string, spec: string): string {
  const base = resolve(dirname(from), spec);
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`cannot resolve ${spec} from ${from}`);
}

/** Every bare (package) import reachable from `entry`, following relative imports. */
function externalImports(entry: string): Set<string> {
  const seen = new Set<string>();
  const external = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const spec = (match[1] ?? match[2])!;
      if (spec.startsWith('.')) visit(resolveLocal(file, spec));
      else external.add(spec);
    }
  };
  visit(entry);
  return external;
}

const TYPE_ONLY = /(?:import|export)\s+type\s[^'"]*?from\s+['"][^'"]+['"]/g;

/** Every source file reachable from `entry`, following the imports a bundler keeps: a type-only import is erased. */
function reachableFiles(entry: string): Set<string> {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const code = readFileSync(file, 'utf8').replace(TYPE_ONLY, '');
    for (const match of code.matchAll(IMPORT)) {
      const spec = (match[1] ?? match[2])!;
      if (spec.startsWith('.')) visit(resolveLocal(file, spec));
    }
  };
  visit(entry);
  return seen;
}

describe('entry boundaries', () => {
  it('./protocol imports nothing', () => {
    expect([...externalImports(`${src}/protocol/index.ts`)]).toEqual([]);
  });

  it('./game imports nothing', () => {
    expect([...externalImports(`${src}/game/index.ts`)]).toEqual([]);
  });

  it('./game/ui imports nothing, and never reaches the generator that reads the design tokens', () => {
    expect([...externalImports(`${src}/game/ui/index.ts`)]).toEqual([]);
    expect([...reachableFiles(`${src}/game/ui/index.ts`)].map((file) => file.slice(src.length + 1)).sort()).toEqual([
      'game/ui/classes.ts',
      'game/ui/index.ts',
      'game/ui/screens.ts',
    ]);
  });

  it('./testing imports nothing', () => {
    expect([...externalImports(`${src}/testing/index.ts`)]).toEqual([]);
  });

  it('./testing/firebase imports no package: it calls the Functions emulator with fetch, never the firebase package', () => {
    expect([...externalImports(`${src}/testing/firebase.ts`)]).toEqual([]);
  });

  it('. imports nothing', () => {
    expect([...externalImports(`${src}/index.ts`)]).toEqual([]);
  });

  it('./manifest imports zod and nothing else', () => {
    expect([...externalImports(`${src}/manifest/index.ts`)]).toEqual(['zod']);
  });

  it('no other entry reaches zod', () => {
    for (const entry of ['protocol', 'game', 'game/ui', 'testing', 'react', 'react/ui']) {
      expect(externalImports(`${src}/${entry}/index.ts`).has('zod'), entry).toBe(false);
    }
    expect(externalImports(`${src}/index.ts`).has('zod')).toBe(false);
  });

  it('./react never reaches @skkuverse/ui', () => {
    const deps = [...externalImports(`${src}/react/index.ts`)];
    expect(deps.filter((d) => d.startsWith('@skkuverse/ui'))).toEqual([]);
    expect(deps.sort()).toEqual(['@skkuverse/tokens', 'react', 'react/jsx-runtime'].filter((d) => deps.includes(d)).sort());
  });

  it('./react/ui is the only entry that imports @skkuverse/ui', () => {
    expect(externalImports(`${src}/react/ui/index.ts`).has('@skkuverse/ui')).toBe(true);
  });

  // WHY: esbuild puts every file an entry reaches into the chunk the page entries share, so one import of
  // `protocol/index.ts` carries the app's parser and the host scripts into every page's bundle. A page's modules import
  // the file they need.
  it('a page never reaches the files only the app needs', () => {
    const appOnly = ['protocol/index.ts', 'protocol/messages.ts', 'protocol/host.ts'].map((file) => `${src}/${file}`);
    for (const entry of ['index', 'game/index', 'game/ui/index', 'react/index']) {
      const reached = reachableFiles(`${src}/${entry}.ts`);
      expect(
        appOnly.filter((file) => reached.has(file)).map((file) => file.slice(src.length + 1)),
        entry,
      ).toEqual([]);
    }
  });
});
