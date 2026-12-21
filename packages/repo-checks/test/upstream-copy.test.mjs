import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { transforms } from '../md.config.mjs';

const root = path.join(import.meta.dirname, '../../..');
const RECORD = '.github/checks/upstream.env';

function record() {
  const text = fs.readFileSync(path.join(root, RECORD), 'utf8');
  return Object.fromEntries([...text.matchAll(/^([A-Z0-9_]+)=(.*)$/gm)].map((match) => [match[1], match[2]]));
}

function githubFiles() {
  return fs
    .readdirSync(path.join(root, '.github'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)));
}

describe('the record of which skkuverse/.github release this repository copies', () => {
  it('gives a release version and the commit it was copied at', () => {
    const { SKKUVERSE_GITHUB_VERSION: version, SKKUVERSE_GITHUB_COMMIT: commit } = record();

    assert.match(version ?? '', /^v\d+\.\d+\.\d+$/, `${RECORD} needs SKKUVERSE_GITHUB_VERSION=v<major>.<minor>.<patch>`);
    assert.match(commit ?? '', /^[0-9a-f]{7,40}$/, `${RECORD} needs SKKUVERSE_GITHUB_COMMIT=<abbreviated or full commit sha>`);
  });

  it('is the only place under .github/ that says which release that is', () => {
    const files = githubFiles();
    assert.ok(files.includes('.github/workflows/checks.yml') && files.includes('.github/checks/versions.env'), 'the scan did not reach the copied files');

    const statements = files
      .filter((file) => file !== RECORD)
      .flatMap((file) =>
        fs
          .readFileSync(path.join(root, file), 'utf8')
          .split('\n')
          .map((line, index) => ({ at: `${file}:${index + 1}`, line }))
          .filter(({ line }) => line.includes('skkuverse/.github') && /\bv\d+\.\d+|\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/.test(line)),
      );

    assert.deepEqual(statements, [], `a release of skkuverse/.github is recorded in ${RECORD}; these lines state one again`);
  });

  it('is what the docs print as the checks version', () => {
    assert.equal(transforms['checks-version'](), record().SKKUVERSE_GITHUB_VERSION);
  });
});
