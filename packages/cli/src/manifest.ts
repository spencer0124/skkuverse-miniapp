import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ManifestError, parseManifest, type Manifest } from '@skkuverse/miniapp/manifest';

/** Where a package keeps its manifest, and where the build copies it to. */
export const MANIFEST_SOURCE = 'public/skkuverse.json';
export const MANIFEST_BUILT = 'skkuverse.json';

/** The registry's manifest fetch cap, which a manifest has to fit. */
export const MAX_MANIFEST_BYTES = 16 * 1024;

export type ManifestRead =
  | { status: 'missing' }
  | { status: 'invalid'; problems: string[] }
  | { status: 'ok'; manifest: Manifest; text: string };

/** Reads and parses the package's manifest. Never throws: a manifest that does not parse is the finding. */
export function readManifest(dir: string): ManifestRead {
  const path = join(dir, MANIFEST_SOURCE);
  if (!existsSync(path)) return { status: 'missing' };
  let text: string;
  try {
    const bytes = statSync(path).size;
    if (bytes > MAX_MANIFEST_BYTES) {
      return { status: 'invalid', problems: [`${MANIFEST_SOURCE} is ${bytes} bytes; the registry reads at most ${MAX_MANIFEST_BYTES}`] };
    }
    text = readFileSync(path, 'utf8');
  } catch (error) {
    return { status: 'invalid', problems: [`${MANIFEST_SOURCE} cannot be read: ${(error as Error).message}`] };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return { status: 'invalid', problems: [`${MANIFEST_SOURCE} is not valid JSON: ${(error as Error).message}`] };
  }
  try {
    return { status: 'ok', manifest: parseManifest(json), text };
  } catch (error) {
    if (!(error instanceof ManifestError)) throw error;
    return { status: 'invalid', problems: error.issues.map(({ path: where, message }) => `${MANIFEST_SOURCE}: ${where}: ${message}`) };
  }
}
