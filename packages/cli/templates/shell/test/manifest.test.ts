import { parseManifest } from '@skkuverse/miniapp/manifest';
import { expect, it } from 'vitest';
import manifest from '../public/skkuverse.json';

it('is a manifest the registry accepts, for this package', () => {
  const parsed = parseManifest(manifest);
  expect(parsed.id).toBe('__ID__');
  expect(parsed.presentation).toBe('shell');
});
