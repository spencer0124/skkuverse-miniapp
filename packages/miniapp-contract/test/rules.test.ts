import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, get, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { judgeN4 } from '../src/observe/n4.ts';
import { serve } from '../src/serve.ts';
import { RunnerError, type Visit } from '../src/session.ts';
import { TEMPLATE_BUILD } from './global-setup.ts';

const pkg = resolve(import.meta.dirname, '..');
const fixture = (name: string) => join(pkg, 'test', 'fixtures', name);

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
}

function contract(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<Run> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(pkg, 'dist', 'cli.js'), ...args], { env });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (status) => done({ status, stdout, stderr }));
  });
}

/** `--json` prints one array and nothing else, as `check --json` does; a run with nothing to say prints `[]`. */
function parsed(run: Run) {
  const findings = run.status === 2 ? [] : (JSON.parse(run.stdout) as Record<string, string>[]);
  return { ...run, findings, rules: findings.map((f) => f.rule) };
}

async function judge(dir: string, id?: string) {
  return parsed(await contract(['--dir', dir, ...(id ? ['--id', id] : []), '--json']));
}

const SHELL = { presentation: 'shell', capabilities: [], backend: { kind: 'none' }, shell: { bar: 'top', header: 'opaque', statusBar: 'dark', background: '#FFFFFF' } };
const GAME = { presentation: 'game', capabilities: [], backend: { kind: 'none' } };

/** A manifest the runner accepts, of the presentation `body` names. */
const manifestOf = (body: Record<string, unknown>) => JSON.stringify({ id: 'page', ...body });

/**
 * A built page with no bundler: `script` runs as its module. It marks `<html>`
 * the way `<MiniappRoot>` does outside the app, so N3 holds. `manifest` is the
 * package's manifest, a shell page's by default.
 */
function page(script: string, env?: string, files: Record<string, string> = {}, manifest: Record<string, unknown> = SHELL): string {
  const dir = mkdtempSync(join(tmpdir(), 'miniapp-contract-page-'));
  mkdirSync(join(dir, 'dist', 'assets'), { recursive: true });
  mkdirSync(join(dir, 'public'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, 'dist', name), text);
  writeFileSync(join(dir, 'public', 'skkuverse.json'), manifestOf(manifest));
  writeFileSync(join(dir, 'dist', 'index.html'), '<!doctype html><html lang="en"><body><script type="module" src="/assets/index-a1b2c3d4.js"></script></body></html>');
  writeFileSync(join(dir, 'dist', 'assets', 'index-a1b2c3d4.js'), `document.documentElement.setAttribute('data-sv-chrome', '');\n${script}`);
  if (env !== undefined) writeFileSync(join(dir, '.env.production'), env);
  return dir;
}

/** A repository whose apps/<id> holds a copy of the build in `dir`, with `entry` as its deploy.config.json line. */
function repository(dir: string, entry: Record<string, unknown>, id = basename(dir)): string {
  const root = mkdtempSync(join(tmpdir(), 'miniapp-contract-repo-'));
  cpSync(join(dir, 'dist'), join(root, 'apps', id, 'dist'), { recursive: true });
  cpSync(join(dir, 'public', 'skkuverse.json'), join(root, 'apps', id, 'public', 'skkuverse.json'));
  writeFileSync(join(root, 'deploy.config.json'), JSON.stringify({ apps: { [id]: { project: `miniapp-${id}`, ...entry } } }));
  return root;
}

interface Sink {
  origin: string;
  requests: string[];
  upgrades: string[];
  close(): Promise<void>;
}

/** A backend on 127.0.0.1 that logs every request and every WebSocket handshake that reaches it. */
async function sink(answer: (request: IncomingMessage) => { status: number; headers?: Record<string, string> }): Promise<Sink> {
  const requests: string[] = [];
  const upgrades: string[] = [];
  const server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    const { status, headers } = answer(request);
    response.writeHead(status, headers).end();
  });
  server.on('upgrade', (request, socket) => {
    upgrades.push(String(request.url));
    socket.destroy();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    upgrades,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

describe('the fixtures', () => {
  test.concurrent('n1-bad breaks N1 and only N1, with a finding in the shape of check --json', async () => {
    const run = await judge(fixture('n1-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N1']);
    assert.deepEqual(run.findings[0], {
      id: 'n1-bad',
      rule: 'N1',
      level: 'error',
      message: 'a click on <a> "site" in / navigated to https://example.org/ with no link.open for it. Inside the app, leave the page through Link.open() or Link.handleClick()',
      spec: 'docs/reference/miniapp-spec.md#page',
    });
  });

  test.concurrent('n2-bad breaks N2 and only N2, naming the key', async () => {
    const run = await judge(fixture('n2-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N2']);
    assert.match(run.findings[0]!.message!, /query key "debug": with \?debug=1 the page shows other text/);
  });

  test.concurrent('n3-bad breaks N3 and only N3, naming the route', async () => {
    const run = await judge(fixture('n3-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N3']);
    assert.match(run.findings[0]!.message!, /^\/about renders outside <MiniappRoot>/);
  });

  test.concurrent('n4-bad breaks N4 once per cause: an origin .env.production does not name, and cookies', async () => {
    const run = await judge(fixture('n4-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N4', 'N4']);
    assert.match(run.findings[0]!.message!, /called https:\/\/api\.elsewhere\.example\/me, an origin that no VITE_\* value/);
    assert.match(run.findings[1]!.message!, /asked to send cookies to https:\/\/api\.elsewhere\.example\/me/);
    assert.equal(run.findings[1]!.spec, 'docs/reference/miniapp-spec.md#backend');
  });

  test.concurrent('good keeps every rule and has nothing to say', async () => {
    const run = await judge(fixture('good'));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('the miniapp template keeps every rule and has nothing to say', async () => {
    const run = await judge(TEMPLATE_BUILD.shell, 'template');
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });
});

describe('a game', () => {
  test.concurrent('game-good keeps every rule: it boots through bootGame, posts only what the app accepts and has no <MiniappRoot>', async () => {
    const run = await judge(fixture('game-good'));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('the game template keeps every rule', async () => {
    const run = await judge(TEMPLATE_BUILD.game, 'template');
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('game-n6-bad breaks N6 and only N6, with the finding of a shell page that leaves with no link.open', async () => {
    const run = await judge(fixture('game-n6-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N6']);
    assert.deepEqual(run.findings[0], {
      id: 'game-n6-bad',
      rule: 'N6',
      level: 'error',
      message: 'a click on <a> "site" in / navigated to https://example.org/ with no link.open for it. Inside the app, leave the page through Link.open() or Link.handleClick()',
      spec: 'docs/reference/miniapp-spec.md#page',
    });
  });

  test.concurrent('a debug key a game reads in its production build breaks N6, and queryParams lists it as it does for N2', async () => {
    const script = `const debug = new URLSearchParams(location.search).get('debug');
document.body.append(debug ? 'debug on' : 'ready');
window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');`;
    const run = await judge(page(script, undefined, {}, GAME));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N6']);
    assert.match(run.findings[0]!.message!, /query key "debug": with \?debug=1 the page shows other text \("debug on"\)/);
  });

  test.concurrent('game-p1-bad breaks P1 and only P1, naming the method the registry does not list', async () => {
    const run = await judge(fixture('game-p1-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P1']);
    assert.equal(
      run.findings[0]!.message,
      '/ posted game.over, which the app refuses: the method is not in the registry, or its params fail the method\'s guard. Send through the SDK, which builds only the messages the registry lists',
    );
    assert.equal(run.findings[0]!.spec, 'docs/reference/miniapp-spec.md#page');
  });

  test.concurrent('game-p2-bad breaks P2 and only P2: the page posts no app.ready', async () => {
    const run = await judge(fixture('game-p2-bad'));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P2']);
    assert.match(run.findings[0]!.message!, /^\/ posted no app\.ready after it loaded with the host present\. Boot through bootGame/);
  });

  test.concurrent('a shell page is not held to P2: it may post nothing', async () => {
    const run = await judge(page(`document.body.append('quiet');`));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('a shell page that posts text the app cannot read breaks P1 too', async () => {
    const script = `document.body.append('talks');
window.ReactNativeWebView?.postMessage('not json');`;
    const run = await judge(page(script));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P1']);
    assert.match(run.findings[0]!.message!, /^\/ posted a message the app cannot read: not json\./);
  });

  test.concurrent('a game whose backend is http may call that origin, and N4 holds it to .env.production', async () => {
    const script = `fetch('https://api.example.com/me').catch(() => {});
document.body.append('me');
window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');`;
    const http = { ...GAME, backend: { kind: 'http', origins: ['https://api.example.com'] } };
    const run = await judge(page(script, undefined, {}, http));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N4']);
    assert.match(run.findings[0]!.message!, /^the load of \/ called https:\/\/api\.example\.com\/me, an origin that no VITE_\* value/);
  });

  test.concurrent('a game is served under the game headers, so a connection they refuse (connect-src) is an N4 finding', async () => {
    const script = `fetch('https://api.example.com/me').catch(() => {});
document.body.append('me');
window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');`;
    const run = await judge(page(script, undefined, {}, GAME));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N4']);
    assert.equal(run.findings[0]!.level, 'error');
    assert.match(run.findings[0]!.message!, /^the load of \/ connected to https:\/\/api\.example\.com\/me, which the production CSP refuses \(connect-src\)/);
  });

  test.concurrent('a resource another directive refuses (img-src) is a warning, not a runner error', async () => {
    const script = `new Image().src = 'https://img.example.com/a.png';
document.body.append('img');
window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');`;
    const run = await judge(page(script, undefined, {}, GAME));
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(run.findings.map((f) => [f.rule, f.level]), [['N4', 'warn']]);
    assert.match(run.findings[0]!.message!, /^the production CSP blocked https:\/\/img\.example\.com\/a\.png \(img-src\) during the load of \//);
  });

  test.concurrent('a script the CSP blocks in a game is still a runner error', async () => {
    const script = `document.body.append(String(eval('1 + 1')));
window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');`;
    const run = await judge(page(script, undefined, {}, GAME));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /the production CSP blocked eval \(script-src\) during the load of \//);
  });

  test.concurrent('a game that sends app.ready only from a click handler breaks P2: the app holds its events until it hears it', async () => {
    const script = `const start = document.createElement('button');
start.textContent = 'start';
start.onclick = () => window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');
document.body.append(start);`;
    const run = await judge(page(script, undefined, {}, GAME));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P2']);
  });

  /** A game that is ready at load and posts `bad` when the app sends `event`. */
  const gameThatPostsOn = (event: string, bad = 'not json') => `window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');
window.addEventListener('skkuverse:message', (e) => { if (e.detail.event === ${JSON.stringify(event)}) window.ReactNativeWebView.postMessage(${JSON.stringify(bad)}); });`;

  test.concurrent('a game whose back handler posts a message the app cannot read breaks P1', async () => {
    const run = await judge(page(gameThatPostsOn('app.back'), undefined, {}, GAME));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P1']);
    assert.match(run.findings[0]!.message!, /^\/ posted a message the app cannot read: not json\./);
  });

  test.concurrent('a game whose pause handler posts a method the registry does not list breaks P1', async () => {
    const bad = '{"id":"over-1","method":"game.over","params":{}}';
    const run = await judge(page(gameThatPostsOn('app.visibility', bad), undefined, {}, GAME));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P1']);
    assert.match(run.findings[0]!.message!, /^\/ posted game\.over, which the app refuses/);
  });

  test.concurrent('a shell page gets no host events, so the same handler is not run', async () => {
    const run = await judge(page(gameThatPostsOn('app.back')));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('a game is not judged on N3: the same build as a shell page leaves <html> unmarked', async () => {
    const asGame = await judge(fixture('game-good'));
    assert.deepEqual(asGame.rules, []);
    const dir = mkdtempSync(join(tmpdir(), 'miniapp-contract-as-shell-'));
    cpSync(join(fixture('game-good'), 'dist'), join(dir, 'dist'), { recursive: true });
    mkdirSync(join(dir, 'public'));
    writeFileSync(join(dir, 'public', 'skkuverse.json'), manifestOf(SHELL));
    const asShell = await judge(dir, 'as-shell');
    assert.ok(asShell.rules.includes('N3'), JSON.stringify(asShell.findings));
  });

  test.concurrent('a page that posts link.open with a url that is not http is a P1 finding, not a runner error', async () => {
    const run = await judge(page(`window.ReactNativeWebView.postMessage('{"id":"a","method":"link.open","params":{"url":"javascript:alert(1)"}}');
document.body.append('x');`));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P1']);
    assert.match(run.findings[0]!.message!, /^\/ posted link\.open, which the app refuses/);
  });

  test.concurrent('the same fetch from a shell page is judged, because the shell headers do not refuse it', async () => {
    const run = await judge(page(`fetch('https://api.example.com/me').catch(() => {}); document.body.append('me');`));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N4']);
  });

  test.concurrent('a game that loops for ever on the first press is a runner error, not a hang', async () => {
    const script = `const start = document.createElement('button');
start.textContent = 'start';
start.onclick = () => { for (;;); };
document.body.append(start);
window.ReactNativeWebView.postMessage('{"method":"app.ready","params":{}}');`;
    const started = Date.now();
    const run = await judge(page(script, undefined, {}, GAME));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /did not answer the runner for 10 s, so it is stuck or too busy to judge/);
    assert.ok(Date.now() - started < 60_000, 'the runner gave up in time');
  });
});

describe('one run holds both presentations', () => {
  /** A repository whose apps/ holds a copy of each build in `builds`, by id. */
  function repositoryOf(builds: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), 'miniapp-contract-repo-'));
    const apps: Record<string, unknown> = {};
    for (const [id, dir] of Object.entries(builds)) {
      cpSync(join(dir, 'dist'), join(root, 'apps', id, 'dist'), { recursive: true });
      cpSync(join(dir, 'public', 'skkuverse.json'), join(root, 'apps', id, 'public', 'skkuverse.json'));
      apps[id] = { project: `${dir.includes('game') ? 'game' : 'miniapp'}-${id}` };
    }
    writeFileSync(join(root, 'deploy.config.json'), JSON.stringify({ apps }));
    return root;
  }

  test('a shell page and a game under apps/ are judged together, and one report names each', async () => {
    const root = repositoryOf({ good: fixture('good'), 'game-good': fixture('game-good') });
    const run = parsed(await contract(['--root', root, '--json']));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test('every finding of the run is in one array, each with its package id', async () => {
    const root = repositoryOf({ 'n1-bad': fixture('n1-bad'), 'game-p2-bad': fixture('game-p2-bad'), 'game-n6-bad': fixture('game-n6-bad') });
    const run = parsed(await contract(['--root', root, '--json']));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.findings.map((f) => [f.id, f.rule]), [['game-n6-bad', 'N6'], ['game-p2-bad', 'P2'], ['n1-bad', 'N1']]);
  });

  test('the text report names the package and the rule of each finding, and a package that keeps them', async () => {
    const root = repositoryOf({ good: fixture('good'), 'game-p2-bad': fixture('game-p2-bad') });
    const run = await contract(['--root', root]);
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stdout, /^✗ game-p2-bad P2 \/ posted no app\.ready/m);
    assert.match(run.stdout, /^✓ good$/m);
  });

  test('a game that keeps every rule prints its check mark and nothing else', async () => {
    const root = repositoryOf({ 'game-good': fixture('game-good') });
    const run = await contract(['--root', root, 'game-good']);
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '✓ game-good\n' }, run.stderr);
  });

  test('a package with no manifest is not judged: the runner cannot tell which rules apply', async () => {
    const dir = page(`document.body.append('x');`);
    rmSync(join(dir, 'public', 'skkuverse.json'));
    const run = await contract(['--dir', dir, '--id', 'bare', '--json']);
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /bare has no manifest: public\/skkuverse\.json does not exist/);
  });

  test('a manifest that does not parse is not judged, and the error names the problem', async () => {
    const dir = page(`document.body.append('x');`, undefined, {}, { presentation: 'game' });
    writeFileSync(join(dir, 'public', 'skkuverse.json'), JSON.stringify({ presentation: 'game' }));
    const run = await contract(['--dir', dir, '--id', 'thin', '--json']);
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /thin: .*skkuverse\.json does not parse: invalid manifest/);
  });

  test('the manifest of public/ decides the rules, as it does for ship, and the copy in dist/ is not read', async () => {
    const dir = page(`document.body.append('x');`, undefined, {}, GAME);
    writeFileSync(join(dir, 'dist', 'skkuverse.json'), manifestOf(SHELL));
    const run = parsed(await contract(['--dir', dir, '--id', 'pub', '--json']));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['P2'], 'read as a game, which the app expects app.ready from');
  });
});

describe('N4 CORS', () => {
  let backend: Sink;
  let answer: (request: IncomingMessage) => { status: number; headers?: Record<string, string> } = () => ({ status: 204 });
  const production = 'https://shop.mini.skkuverse.com';

  beforeAll(async () => {
    backend = await sink((request) => answer(request));
  });
  afterAll(() => backend.close());

  const visitCalling = (url: string, method = 'PUT', preflightHeaders = ['authorization']): Visit => ({
    path: '/',
    posted: [],
    loaded: [],
    csp: [],
    departures: [],
    outbound: [{ url, method, preflightHeaders, transport: 'http', trigger: 'the load of /' }],
    requests: [],
    cookieAsks: [],
    routes: ['/'],
    text: '',
    rootMarked: false,
    unclicked: 0,
  });

  test('a backend that allows the production origin, method and headers passes', async () => {
    answer = ({ headers }) => ({
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': String(headers.origin),
        'Access-Control-Allow-Methods': String(headers['access-control-request-method']),
        'Access-Control-Allow-Headers': String(headers['access-control-request-headers']),
      },
    });
    assert.deepEqual(await judgeN4([visitCalling(`${backend.origin}/cart`)], new Set([backend.origin]), production), []);
  });

  test('a backend that does not allow the production origin breaks N4', async () => {
    answer = () => ({ status: 204, headers: { 'Access-Control-Allow-Origin': 'https://elsewhere.example' } });
    const findings = await judgeN4([visitCalling(`${backend.origin}/cart`)], new Set([backend.origin]), production);
    assert.deepEqual(findings.map((f) => f.rule), ['N4']);
    assert.match(findings[0]!.message, /does not allow https:\/\/shop\.mini\.skkuverse\.com to PUT http:\/\/127\.0\.0\.1:\d+\/cart through CORS: Access-Control-Allow-Origin is "https:\/\/elsewhere\.example"/);
  });

  test('a backend that does not allow a header the page sets breaks N4', async () => {
    answer = ({ headers }) => ({ status: 204, headers: { 'Access-Control-Allow-Origin': String(headers.origin), 'Access-Control-Allow-Methods': 'PUT' } });
    const findings = await judgeN4([visitCalling(`${backend.origin}/cart`)], new Set([backend.origin]), production);
    assert.deepEqual(findings.map((f) => f.rule), ['N4']);
    assert.match(findings[0]!.message, /Access-Control-Allow-Headers does not allow authorization/);
  });

  test('Access-Control-Allow-Headers: * allows any header but Authorization, which the answer must name', async () => {
    answer = ({ headers }) => ({ status: 204, headers: { 'Access-Control-Allow-Origin': String(headers.origin), 'Access-Control-Allow-Methods': 'PUT', 'Access-Control-Allow-Headers': '*' } });
    assert.deepEqual(await judgeN4([visitCalling(`${backend.origin}/cart`, 'PUT', ['x-token'])], new Set([backend.origin]), production), []);
    const findings = await judgeN4([visitCalling(`${backend.origin}/cart`)], new Set([backend.origin]), production);
    assert.deepEqual(findings.map((f) => f.rule), ['N4']);
    assert.match(findings[0]!.message, /Access-Control-Allow-Headers does not allow authorization/);
  });

  test('each URL is checked, so a path that refuses the origin breaks N4 beside one that allows it', async () => {
    answer = ({ url, headers }) => {
      const allowed: Record<string, string> = { 'Access-Control-Allow-Origin': String(headers.origin), 'Access-Control-Allow-Methods': 'PUT', 'Access-Control-Allow-Headers': 'authorization' };
      return { status: 204, headers: url === '/public' ? allowed : {} };
    };
    const visit = visitCalling(`${backend.origin}/public`);
    visit.outbound.push(...visitCalling(`${backend.origin}/private`).outbound);
    const findings = await judgeN4([visit], new Set([backend.origin]), production);
    assert.deepEqual(findings.map((f) => f.rule), ['N4']);
    assert.match(findings[0]!.message, /does not allow https:\/\/shop\.mini\.skkuverse\.com to PUT http:\/\/127\.0\.0\.1:\d+\/private through CORS: Access-Control-Allow-Origin is missing/);
  });

  test('a simple GET sends no preflight, so a backend that refuses OPTIONS but allows the GET passes', async () => {
    answer = ({ method }) => (method === 'OPTIONS' ? { status: 405 } : { status: 200, headers: { 'Access-Control-Allow-Origin': '*' } });
    backend.requests.length = 0;
    assert.deepEqual(await judgeN4([visitCalling(`${backend.origin}/data?page=2`, 'GET', [])], new Set([backend.origin]), production), []);
    assert.deepEqual(backend.requests, ['GET /data?page=2']);
  });

  test('a simple GET whose answer allows no origin breaks N4', async () => {
    answer = () => ({ status: 200 });
    const findings = await judgeN4([visitCalling(`${backend.origin}/data`, 'GET', [])], new Set([backend.origin]), production);
    assert.deepEqual(findings.map((f) => [f.rule, f.level]), [['N4', 'error']]);
    assert.match(findings[0]!.message, /to GET http:\/\/127\.0\.0\.1:\d+\/data through CORS: Access-Control-Allow-Origin is missing in its answer to GET/);
  });

  test('a simple POST is not sent: the runner says it did not check it', async () => {
    answer = () => ({ status: 204 });
    backend.requests.length = 0;
    const findings = await judgeN4([visitCalling(`${backend.origin}/vote`, 'POST', [])], new Set([backend.origin]), production);
    assert.deepEqual(findings.map((f) => [f.rule, f.level]), [['N4', 'warn']]);
    assert.match(findings[0]!.message, /did not check CORS for POST http:\/\/127\.0\.0\.1:\d+\/vote/);
    assert.deepEqual(backend.requests, []);
  });

  test('a backend that cannot be reached is a runner error, not a verdict', async () => {
    await assert.rejects(judgeN4([visitCalling('http://127.0.0.1:9/cart')], new Set(['http://127.0.0.1:9']), production), RunnerError);
  });
});

describe('the page reaches nothing', () => {
  test.concurrent('a WebSocket to another origin never connects, and N4 reports it', async () => {
    const backend = await sink(() => ({ status: 404 }));
    try {
      const socket = `${backend.origin.replace('http:', 'ws:')}/live`;
      const run = await judge(page(`new WebSocket(${JSON.stringify(socket)}); document.body.append('live');`));
      assert.deepEqual(backend.upgrades, []);
      assert.equal(run.status, 1, run.stderr);
      assert.deepEqual(run.rules, ['N4']);
      assert.match(run.findings[0]!.message!, new RegExp(`the load of / opened a WebSocket to ${socket.replaceAll('.', '\\.')}, an origin that no VITE_\\* value`));
    } finally {
      await backend.close();
    }
  });

  test.concurrent('a WebSocket a Worker opens, which the page routing cannot see, never connects, and the run prints it', async () => {
    const backend = await sink(() => ({ status: 404 }));
    try {
      const socket = `${backend.origin.replace('http:', 'ws:')}/from-worker`;
      const run = await judge(page(`new Worker('/worker.js'); document.body.append('worker');`, undefined, { 'worker.js': `new WebSocket(${JSON.stringify(socket)});` }));
      assert.deepEqual(backend.upgrades, []);
      assert.equal(run.status, 0, run.stderr);
      assert.deepEqual(run.findings.map((f) => [f.rule, f.level]), [['N4', 'warn']]);
      assert.match(run.findings[0]!.message!, new RegExp(`opened a connection to ${new URL(backend.origin).host.replaceAll('.', '\\.')} that the runner's routing did not see`));
    } finally {
      await backend.close();
    }
  });

  test.concurrent('WebRTC sends no UDP packet, so a STUN or TURN server never hears from the page', async () => {
    const udp = createSocket('udp4');
    const packets: number[] = [];
    udp.on('message', (message) => packets.push(message.length));
    await new Promise<void>((done) => udp.bind(0, '127.0.0.1', done));
    const server = `127.0.0.1:${udp.address().port}`;
    try {
      const script = `const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:${server}' }, { urls: 'turn:${server}?transport=udp', username: 'u', credential: 'p' }] });
peer.createDataChannel('x');
peer.createOffer().then((offer) => peer.setLocalDescription(offer));
document.body.append('rtc');`;
      const run = await judge(page(script));
      assert.deepEqual(packets, []);
      assert.equal(run.status, 0, run.stderr);
      assert.deepEqual(run.findings.map((f) => [f.rule, f.level]), [['N4', 'warn']]);
      assert.equal(
        run.findings[0]!.message,
        `the load of / created an RTCPeerConnection with the ICE servers stun:${server}, turn:${server}?transport=udp. The runner lets WebRTC send no UDP, so no packet reached them, and does not judge them`,
      );
    } finally {
      udp.close();
    }
  });

  for (const [when, script, trigger] of [
    ['a load with a query key, for N2', `if (new URLSearchParams(location.search).get('live')) new Worker('/worker.js');`, 'the load of /?live=1'],
    ['a load with no host, for N3', `if (!window.ReactNativeWebView) new Worker('/worker.js');`, 'the load of /'],
  ] as const) {
    test.concurrent(`a connection refused during ${when} is printed too`, async () => {
      const backend = await sink(() => ({ status: 404 }));
      try {
        const socket = `${backend.origin.replace('http:', 'ws:')}/from-worker`;
        const run = await judge(page(`${script} document.body.append('worker');`, undefined, { 'worker.js': `new WebSocket(${JSON.stringify(socket)});` }));
        assert.deepEqual(backend.upgrades, []);
        assert.equal(run.status, 0, run.stderr);
        assert.deepEqual(run.findings.map((f) => [f.rule, f.level]), [['N4', 'warn']]);
        assert.match(run.findings[0]!.message!, new RegExp(`^${trigger.replaceAll('?', '\\?')} opened a connection to ${new URL(backend.origin).host.replaceAll('.', '\\.')} that the runner's routing did not see`));
      } finally {
        await backend.close();
      }
    });
  }

  test.concurrent('a WebSocket to a backend .env.production names never connects either, and passes', async () => {
    const backend = await sink(() => ({ status: 404 }));
    try {
      const socket = `${backend.origin.replace('http:', 'ws:')}/live`;
      const run = await judge(page(`new WebSocket(${JSON.stringify(socket)}); document.body.append('live');`, `VITE_LIVE_URL=${socket}\n`));
      assert.deepEqual(backend.upgrades, []);
      assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
    } finally {
      await backend.close();
    }
  });
});

describe('N4 judges every load', () => {
  test.concurrent('a request only the load with no host makes, for N3, breaks N4', async () => {
    const run = await judge(page(`if (!window.ReactNativeWebView) fetch('https://api.elsewhere.example/me', { credentials: 'include' }).catch(() => {}); document.body.append('me');`));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N4', 'N4']);
    assert.match(run.findings[0]!.message!, /^the load of \/ called https:\/\/api\.elsewhere\.example\/me, an origin that no VITE_\* value/);
    assert.match(run.findings[1]!.message!, /^the load of \/ asked to send cookies to https:\/\/api\.elsewhere\.example\/me/);
  });

  test.concurrent('an EventSource that sends cookies breaks N4', async () => {
    const run = await judge(page(`new EventSource('https://api.elsewhere.example/stream', { withCredentials: true }); document.body.append('stream');`));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N4', 'N4']);
    assert.match(run.findings[1]!.message!, /asked to send cookies to https:\/\/api\.elsewhere\.example\/stream/);
  });
});

describe('the server', () => {
  test('answers a request target it cannot read as a path, and keeps serving', async () => {
    const { server, origin } = await serve(join(fixture('good'), 'dist'), { presentation: 'shell', backend: { kind: 'none' } });
    const status = (path: string) =>
      new Promise<number | undefined>((done, fail) => get(`${origin}${path}`, (response) => done(response.resume().statusCode)).on('error', fail));
    try {
      assert.equal(await status('//%'), 200, 'the single-page fallback answers it, as it answers any path');
      assert.equal(await status('/'), 200);
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  });
});

describe('N2 compares what the page requests', () => {
  test.concurrent('a query key that changes only a request address breaks N2', async () => {
    const script = `const api = new URLSearchParams(location.search).get('api') ?? '';
fetch(api + '/items').catch(() => {});
document.body.append('items');`;
    const run = await judge(page(script));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N2']);
    assert.match(run.findings[0]!.message!, /query key "api": with \?api=1 the page requests other addresses \(GET http:\/\/127\.0\.0\.1:\d+\/1\/items\)/);
  });
});

/**
 * Runs `done` after 600 ms of work split into 10 ms tasks, the way React's
 * scheduler splits a render, so the page sends nothing for longer than the
 * quiet window while it is still busy.
 */
const AFTER_WORK = `const afterWork = (done) => {
  const channel = new MessageChannel();
  let tasks = 60;
  channel.port1.onmessage = () => {
    const end = performance.now() + 10;
    while (performance.now() < end);
    if (--tasks > 0) channel.port2.postMessage(null);
    else done();
  };
  channel.port2.postMessage(null);
};
`;

describe('a load is read after the page has done its work', () => {
  test.concurrent('a page that marks its root after 600 ms of queued work keeps N3', async () => {
    const script = `${AFTER_WORK}document.documentElement.removeAttribute('data-sv-chrome');
afterWork(() => {
  document.documentElement.setAttribute('data-sv-chrome', '');
  document.body.append('ready');
});`;
    const run = await judge(page(script));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('a change at the end of queued work starts the quiet window over, so a root marked 100 ms later keeps N3', async () => {
    const script = `${AFTER_WORK}document.documentElement.removeAttribute('data-sv-chrome');
afterWork(() => {
  document.body.append('ready');
  setTimeout(() => document.documentElement.setAttribute('data-sv-chrome', ''), 100);
});`;
    const run = await judge(page(script));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 0, stdout: '[]\n' }, run.stderr);
  });

  test.concurrent('a debug key whose text appears after 600 ms of queued work breaks N2', async () => {
    const script = `${AFTER_WORK}const debug = new URLSearchParams(location.search).get('debug');
afterWork(() => document.body.append(debug ? 'debug on' : 'ready'));`;
    const run = await judge(page(script));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.rules, ['N2']);
    assert.match(run.findings[0]!.message!, /query key "debug": with \?debug=1 the page shows other text \("debug on"\)/);
  });
});

describe('operatorPaths and queryParams in deploy.config.json', () => {
  test.concurrent('a skipped path or key fails nothing, and every skip is printed as a warn line', async () => {
    const root = repository(fixture('n3-bad'), { operatorPaths: ['/about'] });
    const run = parsed(await contract(['--root', root, '--json']));
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(run.findings.map((f) => [f.rule, f.level]), [['N3', 'warn']]);
    assert.match(run.findings[0]!.message!, /did not load \/about or any route under it, because operatorPaths in deploy\.config\.json lists it\. The crawl reached \/about/);

    const text = await contract(['--root', repository(fixture('n2-bad'), { queryParams: ['debug'] })]);
    assert.equal(text.status, 0, text.stderr);
    assert.match(text.stdout, /^! n2-bad N2 did not load \/ with the query key "debug", because queryParams in deploy\.config\.json lists it$/m);
  });

  test.concurrent('the N3 failure that points at operatorPaths says the skip is printed', async () => {
    const run = await judge(fixture('n3-bad'));
    assert.match(run.findings[0]!.message!, /list it in operatorPaths if it is an operator page; the runner prints every path it skips/);
  });

  test.concurrent('/admin covers /admin and every route under it, not /admin.html, which is another path', async () => {
    const dir = page(`document.body.innerHTML = '<a href="/admin.html">admin</a>';`, undefined, { 'admin.html': '<!doctype html><html lang="en"><body>admin</body></html>' });
    const run = parsed(await contract(['--root', repository(dir, { operatorPaths: ['/admin'] }, 'club'), '--json']));
    assert.equal(run.status, 1, run.stderr);
    assert.deepEqual(run.findings.map((f) => [f.rule, f.level]), [['N3', 'warn'], ['N3', 'error']]);
    assert.match(run.findings[0]!.message!, /did not load \/admin or any route under it, .* The crawl reached no route under it/);
    assert.match(run.findings[1]!.message!, /^\/admin\.html renders outside <MiniappRoot>/);
  });

  for (const paths of [[''], ['/'], ['settings']]) {
    test.concurrent(`operatorPaths ${JSON.stringify(paths)} is refused with exit 2`, async () => {
      const run = await contract(['--root', repository(fixture('n3-bad'), { operatorPaths: paths }), '--json']);
      assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
      assert.match(run.stderr, /apps\.n3-bad\.operatorPaths: ".*" must start with \/ and name at least one segment, such as "\/admin"/);
    });
  }
});

describe('runner errors exit 2', () => {
  test('with no Chromium, it names the install command', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'miniapp-contract-no-browser-'));
    const run = await contract(['--dir', fixture('good'), '--json'], { ...process.env, PLAYWRIGHT_BROWSERS_PATH: empty });
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /Chromium for Playwright [\d.]+ is not installed\. Install it with: npx miniapp-contract install/);
  });

  test('a page the production CSP blocks is not judged', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'miniapp-contract-csp-'));
    mkdirSync(join(dir, 'dist', 'assets'), { recursive: true });
    mkdirSync(join(dir, 'public'));
    writeFileSync(join(dir, 'public', 'skkuverse.json'), manifestOf(SHELL));
    writeFileSync(join(dir, 'dist', 'index.html'), '<!doctype html><html lang="en"><body><script type="module" src="/assets/index-a1b2c3d4.js"></script></body></html>');
    writeFileSync(join(dir, 'dist', 'assets', 'index-a1b2c3d4.js'), "document.body.append(String(eval('1 + 1')));");
    const run = await contract(['--dir', dir, '--id', 'csp', '--json']);
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /the production CSP blocked eval \(script-src\) during the load of \//);
  });

  test('a page that shows other text on a second plain load is not judged, and the error says what differs', async () => {
    const run = await judge(page(`new URLSearchParams(location.search).get('ref');
document.body.append(String(crypto.getRandomValues(new Uint32Array(1))[0]));`));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /two plain loads of \/ differ: the second one shows other text \("\d+"\) than the first, so N2 cannot compare/);
  });

  test('a page whose scheduler.postTask is gone is not judged, and the error names it', async () => {
    const run = await judge(page(`Object.defineProperty(window, 'scheduler', { value: undefined, configurable: true });`));
    assert.deepEqual({ status: run.status, stdout: run.stdout }, { status: 2, stdout: '' });
    assert.match(run.stderr, /cannot tell when \/ is idle: scheduler\.postTask is unavailable or throws/);
  });

  test('a folder with no build is a usage error', async () => {
    const run = await contract(['--dir', join(pkg, 'src'), '--json']);
    assert.equal(run.status, 2);
    assert.match(run.stderr, /src is not built: .*index\.html does not exist/);
  });
});
