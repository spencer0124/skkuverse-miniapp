import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Backend } from '../src';
import { createFakeHost, type FakeHost } from '../src/testing';
import { firebaseEmulatorBackend } from '../src/testing/firebase';

// The handler against a local HTTP server that speaks the callable protocol, the way the Functions emulator does:
// a POST of { data }, and { result } or { error: { status, message } } back.

interface Seen {
  method: string | undefined;
  url: string | undefined;
  contentType: string | undefined;
  body: string;
}

let server: Server;
let port: number;
let seen: Seen[];
let answer: (request: IncomingMessage, response: ServerResponse) => void;
let win: EventTarget & Record<string, unknown>;
let host: FakeHost | undefined;

beforeEach(async () => {
  seen = [];
  answer = (_request, response) => response.writeHead(200, { 'content-type': 'application/json' }).end('{"result":null}');
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      seen.push({ method: request.method, url: request.url, contentType: request.headers['content-type'], body });
      answer(request, response);
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
  win = new EventTarget() as typeof win;
  vi.stubGlobal('window', win);
});

afterEach(async () => {
  host?.dispose();
  host = undefined;
  vi.unstubAllGlobals();
  await new Promise<void>((done) => {
    server.close(() => done());
    server.closeAllConnections();
  });
});

const json = (status: number, body: unknown) => (_request: IncomingMessage, response: ServerResponse) => {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
};

/** A page whose manifest lists `echo`, hosted with the emulator handler pointed at the local server. */
async function page(options: { port?: number; id?: string } = {}) {
  host = createFakeHost({
    manifest: { id: options.id ?? 'demo', capabilities: ['backend'], backend: { kind: 'firebase', functions: ['echo'] } },
    handlers: { 'backend.call': firebaseEmulatorBackend({ projectId: 'demo-skkuverse', region: 'us-central1', port: options.port ?? port }) },
  });
  host.install();
  await App.ready();
}

describe('firebaseEmulatorBackend', () => {
  it('POSTs { data } to the callable of the page\'s id and resolves the result', async () => {
    answer = (_request, response) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ result: { a: 1 } }));
    await page();

    await expect(Backend.call('echo', { a: 1 })).resolves.toEqual({ a: 1 });

    expect(seen).toEqual([
      { method: 'POST', url: '/demo-skkuverse/us-central1/mini_demo_echo', contentType: 'application/json', body: '{"data":{"a":1}}' },
    ]);
  });

  it('names the callable with the manifest id, hyphens as underscores', async () => {
    await page({ id: 'wave-run' });
    await Backend.call('echo');

    expect(seen[0]?.url).toBe('/demo-skkuverse/us-central1/mini_wave_run_echo');
  });

  it('sends null for a call with no data, because a callable body names its data', async () => {
    await page();
    await Backend.call('echo');

    expect(seen[0]?.body).toBe('{"data":null}');
  });

  it('resolves a falsy result as it is', async () => {
    answer = json(200, { result: 0 });
    await page();

    await expect(Backend.call('echo')).resolves.toBe(0);
  });

  it.each([
    ['PERMISSION_DENIED', 403, 'permission-denied'],
    ['INVALID_ARGUMENT', 400, 'invalid-argument'],
    ['UNAUTHENTICATED', 401, 'unauthenticated'],
    ['RESOURCE_EXHAUSTED', 429, 'resource-exhausted'],
    ['INTERNAL', 500, 'internal'],
  ])('maps the error status %s to the backend code %s, with the callable\'s message', async (status, http, code) => {
    answer = json(http, { error: { message: `refused: ${status}`, status } });
    await page();

    await expect(Backend.call('echo')).rejects.toMatchObject({ name: 'MiniappError', code: 'backend', message: `refused: ${status}`, data: { code } });
  });

  it('reads a status that is unset or not one of the canonical ones as internal, as the protocol says', async () => {
    answer = json(500, { error: { message: 'boom', status: 'EXPLODED' } });
    await page();
    await expect(Backend.call('echo')).rejects.toMatchObject({ code: 'backend', data: { code: 'internal' } });

    answer = json(500, { error: { message: 'boom' } });
    await expect(Backend.call('echo')).rejects.toMatchObject({ code: 'backend', data: { code: 'internal' } });
  });

  it('reads a response that is no callable\'s as internal', async () => {
    await page();
    for (const reply of [
      json(200, { something: 'else' }),
      json(200, [1, 2]),
      json(200, null),
      (_request: IncomingMessage, response: ServerResponse) => response.writeHead(404, { 'content-type': 'text/html' }).end('<html>Not Found</html>'),
    ]) {
      answer = reply;
      await expect(Backend.call('echo')).rejects.toMatchObject({ code: 'backend', data: { code: 'internal' } });
    }
  });

  it('reads an emulator that is not running as unavailable, naming where it looked', async () => {
    const closed = createServer();
    await new Promise<void>((done) => closed.listen(0, '127.0.0.1', done));
    const dead = (closed.address() as AddressInfo).port;
    await new Promise<void>((done) => closed.close(() => done()));
    await page({ port: dead });

    await expect(Backend.call('echo')).rejects.toMatchObject({ code: 'backend', data: { code: 'unavailable' }, message: expect.stringContaining(`127.0.0.1:${dead}`) });
  });

  it('defaults to the emulator\'s own host and port', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      calls.push(url);
      return Promise.resolve(new Response('{"result":1}'));
    });
    await expect(firebaseEmulatorBackend({ projectId: 'demo-skkuverse', region: 'europe-west1' })({ fn: 'echo' }, { id: 'demo' })).resolves.toBe(1);

    expect(calls).toEqual(['http://127.0.0.1:5001/demo-skkuverse/europe-west1/mini_demo_echo']);
  });
});
