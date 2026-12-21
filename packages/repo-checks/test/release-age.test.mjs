import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const root = path.join(import.meta.dirname, '../../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const MINUTES_PER_DAY = 24 * 60;

describe('the release age of a dependency', () => {
  it('is the same number of days for pnpm, Dependabot and zizmor', () => {
    const minutes = Number(/^minimumReleaseAge:\s*(\d+)\s*(?:#.*)?$/m.exec(read('pnpm-workspace.yaml'))?.[1]);
    const dependabot = [...read('.github/dependabot.yml').matchAll(/^\s*default-days:\s*(\d+)\s*$/gm)].map((m) => Number(m[1]));
    const zizmor = Number(/^\s*days:\s*(\d+)\s*$/m.exec(read('.github/checks/zizmor.yml'))?.[1]);

    const days = minutes / MINUTES_PER_DAY;
    assert.ok(Number.isInteger(days), `pnpm-workspace.yaml minimumReleaseAge is ${minutes} minutes, which is not a whole number of days`);
    assert.ok(dependabot.length > 0, '.github/dependabot.yml sets no cooldown default-days');
    for (const value of dependabot) assert.equal(value, days, '.github/dependabot.yml cooldown default-days differs from pnpm-workspace.yaml minimumReleaseAge');
    assert.equal(zizmor, days, '.github/checks/zizmor.yml dependabot-cooldown days differs from pnpm-workspace.yaml minimumReleaseAge');
  });
});
