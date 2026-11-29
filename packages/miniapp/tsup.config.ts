import { mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';
import { gameUiCss } from './src/game/ui/css';

// `./protocol` stays free of DOM and React, `./game` and `./game/ui` of any package (a game
// page's bundle carries this SDK alone), `./react` of `@skkuverse/ui`: only
// `./react/ui` imports it, so a page that uses the hooks without the design
// system installs cleanly. `./manifest` is the one entry that imports `zod`, so
// the schema never reaches a page's bundle. A page's modules import the
// `protocol/` file they need and never its index: esbuild puts every file an
// entry reaches into the chunk the entries share, so the index would carry the
// app's parser and host scripts into every page (test/entry-boundaries.test.ts).
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'protocol/index': 'src/protocol/index.ts',
    'game/index': 'src/game/index.ts',
    'game/ui/index': 'src/game/ui/index.ts',
    'manifest/index': 'src/manifest/index.ts',
    'testing/index': 'src/testing/index.ts',
    'testing/firebase': 'src/testing/firebase.ts',
    'react/index': 'src/react/index.ts',
    'react/ui/index': 'src/react/ui/index.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  target: 'es2022',
  // The screens' stylesheet is generated from the design tokens, so it is built here rather than kept as a copy.
  onSuccess: async () => {
    mkdirSync('dist/game/ui', { recursive: true });
    writeFileSync('dist/game/ui/style.css', gameUiCss());
  },
});
