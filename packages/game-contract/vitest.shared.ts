import { fileURLToPath } from 'node:url';
import type { ViteUserConfig } from 'vitest/config';

/**
 * A source entry outside this package (the game template) imports
 * `@skkuverse/miniapp` and its game entries from a folder with no node_modules
 * of its own; they resolve to this package's copy, the one the fake host comes
 * from. Each entry names its own file, so the entries share the SDK's chunks and
 * with them one transport.
 */
const sdk = (entry: string) => fileURLToPath(import.meta.resolve(`@skkuverse/miniapp${entry}`));

export const shared = {
  resolve: {
    alias: [
      { find: /^@skkuverse\/miniapp$/, replacement: sdk('') },
      { find: /^@skkuverse\/miniapp\/game$/, replacement: sdk('/game') },
      { find: /^@skkuverse\/miniapp\/game\/ui$/, replacement: sdk('/game/ui') },
      { find: /^@skkuverse\/miniapp\/game\/ui\/style\.css$/, replacement: sdk('/game/ui/style.css') },
    ],
  },
  test: {
    environment: 'node',
    // A page pins the clock and the timers on its window; each file gets its own.
    isolate: true,
    testTimeout: 120_000,
  },
} satisfies ViteUserConfig;
