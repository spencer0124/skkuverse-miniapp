/** The game template keeps the contract, played from its source with the real bootGame and the shared screens. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { assertContract, runContract } from '../src/harness';

const template = (path: string) => resolve(import.meta.dirname, '../../cli/templates/game', path);

/** The screens the template has on show, by kind. */
const shown = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]:not([hidden])')].map((screen) => screen.dataset.kind);

test('templates/game keeps the game contract and draws its own screens', async () => {
  const result = await runContract(
    {
      html: readFileSync(template('index.html'), 'utf8'),
      load: () => import(/* @vite-ignore */ template('src/main.ts')),
      // The template scores a press during a run; only the player presses then.
      player: { play: (input) => input.press() },
    },
    { playMs: 20_000 },
  );
  assertContract(result);
  // One handshake: the template takes the back button, so the SDK says so just before app.ready.
  const methods = result.host.methods();
  expect(methods.slice(0, 2)).toEqual(['app.interceptBack', 'app.ready']);
  expect(methods.filter((m) => m === 'haptic.impact').length).toBeGreaterThan(0);
  expect(methods.some((m) => m.startsWith('game.'))).toBe(false);
  // The run started from the start screen's button, survived being hidden, ended after ten seconds and showed its result.
  expect(shown()).toEqual(['result']);
  expect(document.querySelector('[data-kind="result"] .sv-game-score-value')?.textContent).toMatch(/^[1-9]\d*$/);
});
