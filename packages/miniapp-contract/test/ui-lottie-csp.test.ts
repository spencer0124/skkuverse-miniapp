import type { Server } from 'node:http';
import { join, resolve } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { serve } from '../src/serve.ts';

// A shell page that shows a `Toast` with a Lottie animation, served with the headers `ship` writes for a shell page,
// whose CSP has no `unsafe-eval`.

const FIXTURE = join(resolve(import.meta.dirname, 'fixtures/ui-lottie-csp'), 'dist');

let server: Server;
let origin: string;
let browser: Browser;

beforeAll(async () => {
  ({ server, origin } = await serve(FIXTURE, { presentation: 'shell', backend: { kind: 'none' } }));
  browser = await chromium.launch({ headless: true });
});

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => {
    server?.close(() => done());
    server?.closeAllConnections();
  });
});

test('a toast plays its Lottie under the shell page CSP with no violation', async () => {
  const page = await browser.newPage();
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && problems.push(`console: ${message.text()}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { __violations: string[] }).__violations = [...((window as unknown as { __violations?: string[] }).__violations ?? []), event.effectiveDirective];
    });
  });

  await page.goto(`${origin}/`);
  await page.locator('[role="status"] svg path').first().waitFor({ state: 'attached', timeout: 15_000 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const violations = await page.evaluate(() => (window as unknown as { __violations?: string[] }).__violations ?? []);
  await page.close();

  expect(violations).toEqual([]);
  expect(problems).toEqual([]);
});
