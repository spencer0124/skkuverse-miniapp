/**
 * The broken fixture, a page that posts the `game.over` the app no longer takes, fails the contract on
 * every-message-parses, which is what makes CI fail for a page that still speaks the old protocol.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { assertContract, runContract } from '../src/harness';

const html = readFileSync(resolve(import.meta.dirname, '../../cli/templates/game/index.html'), 'utf8');

test('a page that posts game.over breaks every-message-parses', async () => {
  const result = await runContract({ html, load: () => import('./fixtures/stale-game-over') });
  expect(result.problems).toEqual([]);
  expect(result.violations.map((v) => v.rule)).toEqual(['every-message-parses']);
  expect(() => assertContract(result)).toThrow(/every-message-parses \(entry \d+\): does not parse: \{"method":"game\.over"/);
});
