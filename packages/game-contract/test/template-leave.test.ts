/**
 * The template draws Leave only while the app can close the page. A host that comes after the first run ended has
 * not connected when the result screen shows, and the screen gains Leave when it does.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { assertContract, runContract } from '../src/harness';

const template = (path: string) => resolve(import.meta.dirname, '../../cli/templates/game', path);

const leaveButtons = () => [...document.querySelectorAll<HTMLButtonElement>('[data-kind="result"] .sv-game-button-secondary')];
const shown = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]:not([hidden])')].map((screen) => screen.dataset.kind);

/** A press the page guard lets through, as a finger would make it. */
function pressTrusted(target: Element): void {
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'isTrusted', { value: true });
    target.dispatchEvent(event);
  }
}

test('Leave is not drawn before the host is connected, appears on the screen already up when it connects, and closes the page', async () => {
  const before: string[][] = [];
  const result = await runContract(
    {
      html: readFileSync(template('index.html'), 'utf8'),
      load: async () => {
        await import(/* @vite-ignore */ template('src/main.ts'));
        // The run starts with no host, ends after ten seconds, and the host is injected at twelve.
        pressTrusted(document.querySelector('[data-kind="start"] button')!);
        setTimeout(() => before.push([shown().join(), ...leaveButtons().map((b) => b.textContent ?? '')]), 11_000);
      },
      // The runner starts a session from the first screen; this one is already over.
      player: { start: () => {} },
    },
    { hostDelayMs: 12_000, playMs: 500 },
  );
  assertContract(result);

  expect(before).toEqual([['result']]);
  expect(shown()).toEqual(['result']);
  expect(leaveButtons().map((b) => b.textContent)).toEqual(['Leave']);

  pressTrusted(leaveButtons()[0]!);
  expect(result.host.methods()).toContain('app.close');
});
