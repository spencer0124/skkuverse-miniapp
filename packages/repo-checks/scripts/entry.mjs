import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export function runsAsScript(moduleUrl) {
  const [, script] = process.argv;
  if (script === undefined) return false;
  try {
    return moduleUrl === pathToFileURL(fs.realpathSync(script)).href;
  } catch {
    return false;
  }
}
