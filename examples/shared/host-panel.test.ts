import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountHostPanel, toPanelEntry, type LogEntry, type PanelHandle, type PanelHost } from './host-panel';

describe('host panel', () => {
  let log: LogEntry[];
  let listeners: Set<(entry: LogEntry) => void>;
  let host: PanelHost;
  let frame: HTMLElement;
  let panel: HTMLElement;
  let handle: PanelHandle;

  beforeEach(() => {
    vi.useFakeTimers();
    log = [];
    listeners = new Set();
    host = {
      log,
      onLog: (callback) => {
        listeners.add(callback);
        return () => listeners.delete(callback);
      },
      visibility: vi.fn(),
    };
    frame = document.createElement('div');
    panel = document.createElement('div');
    handle = mountHostPanel({ frame, panel, host });
  });

  afterEach(() => {
    handle.dispose();
    vi.useRealTimers();
  });

  const emit = (entry: LogEntry) => {
    log.push(entry);
    for (const listener of listeners) listener(entry);
  };

  it('renders the raw name of a method it has no note for', () => {
    emit({ from: 'page', raw: '{}', message: { method: 'vendor.unheard-of', params: { a: 1 } } });
    const item = panel.querySelector<HTMLElement>('.hp-entry')!;
    expect(item.dataset.method).toBe('vendor.unheard-of');
    expect(item.querySelector('.hp-method')!.textContent).toBe('vendor.unheard-of');
    expect(item.querySelector('.hp-note')).toBeNull();
    expect(item.textContent).toContain('{"a":1}');
  });

  it('renders an entry from the host with the direction app-to-page', () => {
    emit({ from: 'host', event: 'response', data: {} });
    const item = panel.querySelector<HTMLElement>('.hp-entry')!;
    expect(item.dataset.direction).toBe('app-to-page');
    expect(item.querySelector('.hp-method')!.textContent).toBe('response');
    expect(item.querySelector('.hp-note')!.textContent).toBe('The app answers a request.');
  });

  it('shows a page message that did not parse as unparsed, with the raw text', () => {
    expect(toPanelEntry({ from: 'page', raw: 'not json', message: null }, 0)).toMatchObject({
      direction: 'page-to-app',
      method: '(unparsed)',
      params: 'not json',
    });
  });

  it('shows the newest message in the latest bar, and the list keeps them all', () => {
    const bar = panel.querySelector<HTMLElement>('.hp-latest')!;
    expect(bar.hidden).toBe(true);
    emit({ from: 'page', raw: '{}', message: { method: 'app.ready' } });
    emit({ from: 'page', raw: '{}', message: { method: 'link.open', params: {} } });
    expect(bar.hidden).toBe(false);
    expect(bar.dataset.method).toBe('link.open');
    expect(bar.textContent).toBe('page to applink.open');
    expect(panel.querySelectorAll('.hp-entry')).toHaveLength(2);
  });

  it('hides and shows the page from its buttons', () => {
    const [hide, show] = panel.querySelectorAll<HTMLButtonElement>('.hp-button');
    hide!.click();
    show!.click();
    expect(host.visibility).toHaveBeenNthCalledWith(1, false);
    expect(host.visibility).toHaveBeenNthCalledWith(2, true);
  });

  it('lists a cancellation under its own name', () => {
    expect(toPanelEntry({ from: 'page', raw: '{}', message: { cancel: { id: 'r1' } } }, 0)).toMatchObject({ method: 'cancel', params: { id: 'r1' } });
  });

  it('draws the sheet an effect asks for, and closes it on the named method', () => {
    handle.dispose();
    const run = vi.fn();
    handle = mountHostPanel({
      frame,
      panel,
      host,
      sheet: () => ({ title: 'Crashed', action: { label: 'Again', run } }),
      closeSheetOn: ['app.close'],
    });
    emit({ from: 'page', raw: '{}', message: { method: 'link.open', params: {} } });
    expect(frame.querySelector('.hp-sheet-title')!.textContent).toBe('Crashed');
    frame.querySelector<HTMLButtonElement>('.hp-sheet .hp-button')!.click();
    expect(run).toHaveBeenCalledTimes(1);
    emit({ from: 'page', raw: '{}', message: { method: 'app.close', params: {} } });
    expect(frame.querySelector('.hp-sheet')).toBeNull();
  });

  it('shakes the frame for a haptic tap', () => {
    emit({ from: 'page', raw: '{}', message: { method: 'haptic.impact', params: { style: 'light' } } });
    expect(frame.classList.contains('hp-shake')).toBe(true);
    vi.advanceTimersByTime(500);
    expect(frame.classList.contains('hp-shake')).toBe(false);
  });

  it('draws a map card for map.openPlace and a plain sheet for link.open, and closes either from its button', () => {
    handle.dispose();
    handle = mountHostPanel({
      frame,
      panel,
      host,
      sheet: (entry) => ({ title: entry.method, detail: JSON.stringify(entry.params), dismiss: 'Close' }),
    });
    emit({ from: 'page', raw: '{}', message: { method: 'link.open', params: { url: 'https://skkuverse.com/p/m/x' } } });
    expect(frame.querySelector('.hp-sheet-title')!.textContent).toBe('link.open');
    expect(frame.querySelector('.hp-map')).toBeNull();

    emit({ from: 'page', raw: '{}', message: { method: 'map.openPlace', params: { place: 'event:a' } } });
    expect(frame.querySelectorAll('.hp-sheet')).toHaveLength(1);
    expect(frame.querySelector('.hp-map')).not.toBeNull();
    expect(frame.querySelector('.hp-sheet-detail')!.textContent).toBe('{"place":"event:a"}');

    frame.querySelector<HTMLButtonElement>('.hp-sheet .hp-button')!.click();
    expect(frame.querySelector('.hp-sheet')).toBeNull();
  });

  it('lists what the host logged before the panel mounted, then each entry as it is logged', () => {
    handle.dispose();
    log.push({ from: 'page', raw: '{}', message: { method: 'app.ready' } });
    handle = mountHostPanel({ frame, panel, host });
    emit({ from: 'host', event: 'app.visibility', data: { visible: false } });
    expect([...panel.querySelectorAll<HTMLElement>('.hp-entry')].map((i) => i.dataset.method)).toEqual(['app.ready', 'app.visibility']);
  });

  it('stops listing once disposed', () => {
    handle.dispose();
    emit({ from: 'host', event: 'app.visibility', data: { visible: false } });
    expect(panel.querySelectorAll('.hp-entry')).toHaveLength(0);
  });

  it('keeps no more entries than the limit', () => {
    handle.dispose();
    handle = mountHostPanel({ frame, panel, host, maxEntries: 2 });
    for (const event of ['a', 'b', 'c']) emit({ from: 'host', event, data: null });
    expect([...panel.querySelectorAll<HTMLElement>('.hp-entry')].map((i) => i.dataset.method)).toEqual(['b', 'c']);
  });
});
