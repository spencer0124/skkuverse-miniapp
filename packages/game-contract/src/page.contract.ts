/**
 * The contract run of one page, which `src/cli.ts` names through the
 * environment: `CONTRACT_ENTRY` (the module to import), `CONTRACT_HTML` (its
 * index.html), `CONTRACT_NAME` and `CONTRACT_PLAYER` (the game's player module,
 * when it has one). One vitest process a page, because a page pins the clock and
 * the timers on its window for good.
 */
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { assertContract, runContract, type ContractPlayer } from './harness';
import type { ContractMeta } from './outcome.ts';

const entry = process.env.CONTRACT_ENTRY;
const htmlFile = process.env.CONTRACT_HTML;
const name = process.env.CONTRACT_NAME ?? entry;
const playerModule = process.env.CONTRACT_PLAYER;
if (!entry || !htmlFile) throw new Error('run through `game-contract`, which sets CONTRACT_ENTRY and CONTRACT_HTML');

test(`${name} keeps the game contract`, async ({ task }) => {
  const html = readFileSync(htmlFile, 'utf8');
  const player = playerModule
    ? ((await import(/* @vite-ignore */ playerModule)) as { default: ContractPlayer }).default
    : undefined;
  const result = await runContract({ html, load: () => import(/* @vite-ignore */ entry), ...(player ? { player } : {}) });
  // What the session came to, for the log: what the page sent the app. Not console.log, which vitest keeps to itself for a passing test.
  process.stdout.write(`page sent: ${result.host.methods().join(', ')}\n`);
  try {
    assertContract(result);
  } catch (verdict) {
    (task.meta as ContractMeta).contractBroken = true;
    throw verdict;
  }
});
