import { fileURLToPath } from 'node:url';
import type { ViteUserConfig } from 'vitest/config';

/**
 * A source entry outside this package (the game template) imports
 * `@skkuverse/miniapp` and its game entries from a folder with no node_modules
 * of its own; they resolve to this package's copy, the one the fake host comes
 * from. Each entry names its own file, so the entries share the SDK's chunks and
 * with them one transport.
 */
const SDK_ENTRIES = ['', '/game', '/game/ui', '/game/ui/style.css'] as const;

export const shared = {
  resolve: {
    alias: SDK_ENTRIES.map((entry) => ({
      find: new RegExp(`^@skkuverse/miniapp${entry.replace(/[./]/g, '\\$&')}$`),
      replacement: fileURLToPath(import.meta.resolve(`@skkuverse/miniapp${entry}`)),
    })),
  },
  test: {
    environment: 'node',
    // A page pins the clock and the timers on its window; each file gets its own.
    isolate: true,
    testTimeout: 120_000,
  },
} satisfies ViteUserConfig;
