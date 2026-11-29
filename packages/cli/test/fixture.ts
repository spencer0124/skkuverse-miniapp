/**
 * The packages the tests check: one for each presentation, built and
 * installed as `pnpm install` and `vite build` leave them, and passing every rule.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const SDK_VERSION = '0.5.0';

export const SHELL_HTML = `<!DOCTYPE html>
<html lang="ko">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <script type="module" crossorigin src="/assets/index-AbCd1234.js"></script>
  </head>
  <body><div id="root"></div></body>
</html>`;

export const GAME_HTML = `<!DOCTYPE html>
<html lang="ko">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <script type="module" crossorigin src="/assets/index-AbCd1234.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-EfGh5678.css">
  </head>
  <body><canvas id="game"></canvas></body>
</html>`;

export const BOOTS_GAME = `import { bootGame } from '@skkuverse/miniapp/game';\nbootGame({});\n`;

export const shellManifest = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  presentation: 'shell',
  capabilities: [],
  backend: { kind: 'none' },
  shell: { bar: 'top', header: 'opaque', statusBar: 'dark', background: '#FFFFFF' },
  ...extra,
});

export const gameManifest = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  presentation: 'game',
  capabilities: [],
  backend: { kind: 'none' },
  ...extra,
});

export function write(dir: string, files: Record<string, string | null>): void {
  for (const [path, content] of Object.entries(files)) {
    if (content === null) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

/** A shell package that passes every rule, with `files` overriding or (null) deleting paths. */
export function shellPackage(scratch: string, id: string, files: Record<string, string | null> = {}, manifest: object = shellManifest(id)): string {
  const dir = join(mkdtempSync(join(scratch, 'shell-')), id);
  const text = JSON.stringify(manifest);
  write(dir, {
    'package.json': JSON.stringify({
      scripts: { dev: 'vite', build: 'vite build', typecheck: 'tsc --noEmit' },
      dependencies: { '@skkuverse/miniapp': '^0.5.0', react: '^19', 'react-dom': '^19' },
      devDependencies: { vite: '^6', typescript: '^5' },
    }),
    'index.html': SHELL_HTML,
    'vite.config.ts': 'export default {};',
    'tsconfig.json': '{}',
    'public/skkuverse.json': text,
    'src/main.tsx': `<MiniappRoot id="${id}" browser="block" dev={import.meta.env.DEV}>`,
    'README.md': '# app',
    'node_modules/@skkuverse/miniapp/package.json': JSON.stringify({ version: SDK_VERSION }),
    'dist/index.html': SHELL_HTML,
    'dist/skkuverse.json': text,
    'dist/assets/index-AbCd1234.js': '',
    'dist/assets/WantedSans-Bold-DOtFq8Zv.otf': '',
    ...files,
  });
  return dir;
}

/** A game package that passes every rule, with `files` overriding or (null) deleting paths. */
export function gamePackage(scratch: string, id: string, files: Record<string, string | null> = {}, manifest: object = gameManifest(id)): string {
  const dir = join(mkdtempSync(join(scratch, 'game-')), id);
  const text = JSON.stringify(manifest);
  write(dir, {
    'package.json': JSON.stringify({
      scripts: { dev: 'vite', build: 'vite build', typecheck: 'tsc --noEmit' },
      dependencies: { '@skkuverse/miniapp': '^0.5.0' },
      devDependencies: { vite: '^6', typescript: '^5' },
    }),
    'index.html': GAME_HTML,
    'vite.config.ts': 'export default {};',
    'tsconfig.json': '{}',
    'public/skkuverse.json': text,
    'src/main.ts': BOOTS_GAME,
    'README.md': '# game',
    'node_modules/@skkuverse/miniapp/package.json': JSON.stringify({ version: SDK_VERSION }),
    'dist/index.html': GAME_HTML,
    'dist/skkuverse.json': text,
    'dist/assets/index-AbCd1234.js': '',
    'dist/assets/index-EfGh5678.css': '',
    ...files,
  });
  return dir;
}
