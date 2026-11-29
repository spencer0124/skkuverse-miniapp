import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

// The fake host runs under a CSP with no `unsafe-eval` and no inline script: the page of `fixtures/fake-host-csp`
// boots the host, completes the handshake, calls its backend and shows an ad, in a real Chromium that enforces the
// policy. A control page that calls `new Function` under the same policy shows the policy bites.

const CSP = "default-src 'self'";
const FIXTURE = join(resolve(import.meta.dirname, 'fixtures/fake-host-csp'), 'dist');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const CONTROL: Record<string, string> = {
  '/control.html': '<!DOCTYPE html><html lang="en"><body><script src="/control.js"></script></body></html>',
  '/control.js': `try { new Function('return 1')(); document.documentElement.setAttribute('data-result', 'ran'); } catch (error) { document.documentElement.setAttribute('data-result', error.name); }`,
};

/** Every file of the built fixture, by the path it is served at. */
function files(dir = FIXTURE, prefix = ''): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) Object.assign(found, files(join(dir, entry.name), `${prefix}/${entry.name}`));
    else found[`${prefix}/${entry.name}`] = readFileSync(join(dir, entry.name), 'utf8');
  }
  return found;
}

let server: Server;
let origin: string;
let browser: Browser;

beforeAll(async () => {
  const built = files();
  const served: Record<string, string> = { ...built, ...CONTROL, '/': built['/index.html']! };
  server = createServer((request, response) => {
    const body = served[new URL(request.url ?? '/', 'http://x').pathname];
    if (body === undefined) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(request.url ?? '') || '.html'] ?? 'text/html; charset=utf-8', 'content-security-policy': CSP }).end(body);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  browser = await chromium.launch({ headless: true });
});

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((done) => {
    server?.close(() => done());
    server?.closeAllConnections();
  });
});

/** Load `path` and read what the page reports, with every CSP violation and page error it raised. */
async function load(path: string) {
  const page = await browser.newPage();
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && problems.push(`console: ${message.text()}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { __violations: string[] }).__violations = [...((window as unknown as { __violations?: string[] }).__violations ?? []), event.effectiveDirective];
    });
  });
  await page.goto(`${origin}${path}`);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-result'), undefined, { timeout: 15_000 });
  const result = await page.evaluate(() => document.documentElement.getAttribute('data-result'));
  const violations = await page.evaluate(() => (window as unknown as { __violations?: string[] }).__violations ?? []);
  await page.close();
  return { result: result ?? '', violations, problems };
}

describe('the fake host under default-src self', () => {
  test('the policy forbids eval: a page that calls new Function is refused', async () => {
    const { result, violations } = await load('/control.html');

    expect(result).toBe('EvalError');
    expect(violations).toContain('script-src');
  });

  test('a page boots the fake host, completes the handshake, calls its backend and shows an ad, with no violation', async () => {
    const { result, violations, problems } = await load('/');

    expect(JSON.parse(result)).toEqual({
      echoed: { a: 1 },
      ad: { granted: true, rewardId: 'test-1' },
      available: true,
      posted: ['app.ready', 'backend.call', 'ads.showRewarded'],
      sent: [
        '{"event":"ads.availability","data":{"placement":"revive","available":true}}',
        expect.stringMatching(/^\{"ack":\{"id":"[^"]+"\}\}$/),
        expect.stringMatching(/^\{"id":"[^"]+","ok":true,"result":\{"a":1\}\}$/),
        expect.stringMatching(/^\{"ack":\{"id":"[^"]+"\}\}$/),
        '{"event":"ads.availability","data":{"placement":"revive","available":false}}',
        expect.stringMatching(/^\{"id":"[^"]+","ok":true,"result":\{"granted":true,"rewardId":"test-1"\}\}$/),
        '{"event":"ads.availability","data":{"placement":"revive","available":true}}',
      ],
    });
    expect(violations).toEqual([]);
    expect(problems).toEqual([]);
  });
});
