import { mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';
import { gameUiCss } from './src/game/ui/css';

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
  onSuccess: async () => {
    mkdirSync('dist/game/ui', { recursive: true });
    writeFileSync('dist/game/ui/style.css', gameUiCss());
  },
});
