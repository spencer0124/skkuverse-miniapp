import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseManifest } from '@skkuverse/miniapp/manifest';
import { createFakeHost, IPHONE_VIEWPORT } from '@skkuverse/miniapp/testing';
import manifest from '../public/skkuverse.json';
import { bootDemo } from './demo';

const page = readFileSync(join(process.cwd(), 'index.html'), 'utf8');

// happy-dom draws nothing, so the canvas gets a context that accepts every call.
function noopContext(): CanvasRenderingContext2D {
  const fn: unknown = new Proxy(() => fn, { get: (_, key) => (key === 'canvas' ? document.createElement('canvas') : fn) });
  return fn as CanvasRenderingContext2D;
}

describe('the wave run demo on the fake host', () => {
  const host = createFakeHost({ manifest: parseManifest(manifest), viewport: IPHONE_VIEWPORT });

  beforeAll(async () => {
    // The page guard pins the timers on its window for good, so the page gets a window of its own and the runner keeps its.
    const win = new Window({ settings: { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true } });
    win.HTMLCanvasElement.prototype.getContext = noopContext as never;
    win.document.write(page);
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', win.document);
    host.install();
    bootDemo(host);
    await host.flush();
  });

  afterAll(() => vi.unstubAllGlobals());

  const screen = (kind: string) => document.querySelector<HTMLElement>(`#frame [data-kind="${kind}"]`)!;

  it('sends app.ready and nothing else of its own, once it listens for the back button', () => {
    expect(host.methods()).toEqual(['app.interceptBack', 'app.ready']);
  });

  it('draws the start screen itself, and the other screens stay hidden', () => {
    expect(screen('start').hidden).toBe(false);
    expect(screen('pause').hidden).toBe(true);
    expect(screen('result').hidden).toBe(true);
  });

  it('lists the page\'s first message in the panel', async () => {
    await vi.waitFor(() => {
      const items = [...document.querySelectorAll<HTMLElement>('#panel .hp-entry')];
      expect(items.map((item) => item.dataset.method)).toContain('app.ready');
      expect(items[0]?.dataset.direction).toBe('page-to-app');
    });
  });

  // The page guard drops a click a script made, so a press on a screen's button is played in the browser run, not here.
  it('draws no pause screen when the app hides the page before a run has begun', async () => {
    host.visibility(false);
    await host.flush();
    host.visibility(true);
    await host.flush();
    expect(screen('pause').hidden).toBe(true);
    expect(screen('start').hidden).toBe(false);
    expect(host.log.filter((entry) => entry.from === 'host' && entry.event === 'app.visibility')).toHaveLength(2);
  });
});
