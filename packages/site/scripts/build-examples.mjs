import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveConfig } from 'vitepress';

const siteDir = path.join(import.meta.dirname, '..');
const examplesDir = path.join(siteDir, '../../examples');

if (!fs.existsSync(examplesDir)) {
  console.error(`build-examples: no examples folder at ${examplesDir}`);
  process.exit(1);
}

const { site, outDir } = await resolveConfig(siteDir, 'build', 'production');

for (const name of fs.readdirSync(examplesDir).sort()) {
  const dir = path.join(examplesDir, name);
  const manifestPath = path.join(dir, 'package.json');
  if (!fs.existsSync(manifestPath)) continue;
  const { scripts = {}, name: packageName } = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  // WHY: an example is a workspace package, so the root install has already linked it to this checkout's SDK. A folder
  // with no build script, such as the shared helpers, is no example.
  if (!scripts.build) continue;
  // WHY: pnpm is pnpm.cmd on Windows, which execFileSync runs only through a shell. The shell does not quote arguments, so
  // the output folder is passed relative to the example, which keeps a space in the checkout path out of the command.
  const pnpm = (...args) => execFileSync('pnpm', ['--filter', packageName, ...args], { cwd: siteDir, stdio: 'inherit', shell: process.platform === 'win32' });
  if (scripts.test) pnpm('run', 'test');
  pnpm('run', 'build', '--base', `${site.base}examples/${name}/`, '--outDir', path.relative(dir, path.join(outDir, 'examples', name)), '--emptyOutDir');
  console.log(`build-examples: ${name} -> ${path.relative(siteDir, path.join(outDir, 'examples', name))}`);
}
