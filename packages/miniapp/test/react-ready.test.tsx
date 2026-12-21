// @vitest-environment happy-dom
import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from '@skkuverse/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, CampusMap, Haptic, Link } from '../src';
import { MiniappRoot, useCapabilities, useIsInApp, useSupported } from '../src/react';
import { MapButton } from '../src/react/ui';
import { createFakeHost, IPHONE_VIEWPORT, type FakeHost, type FakeHostOptions } from '../src/testing';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let hosts: FakeHost[];
let container: HTMLElement;
let unmount: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  win = new EventTarget() as Page;
  hosts = [];
  vi.stubGlobal('window', win);
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(async () => {
  if (unmount) await act(async () => unmount?.());
  unmount = undefined;
  for (const host of hosts) host.dispose();
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function app(options: FakeHostOptions = {}): FakeHost {
  const host = createFakeHost({ viewport: IPHONE_VIEWPORT, ...options, manifest: { presentation: 'shell', capabilities: ['haptic', 'map'], ...options.manifest } });
  hosts.push(host);
  return host;
}

async function render(element: ReactElement) {
  const root = createRoot(container);
  unmount = () => root.unmount();
  await act(async () => root.render(element));
}

const inRoot = (children: ReactElement) => (
  <MiniappRoot id="mukja" browser="allow" dev={false}>
    {children}
  </MiniappRoot>
);

function Probes() {
  return (
    <p>
      {useSupported(Haptic) ? 'haptic:on' : 'haptic:off'} {useSupported(CampusMap) ? 'map:on' : 'map:off'} {useSupported(Link) ? 'link:on' : 'link:off'}
    </p>
  );
}

describe('useSupported', () => {
  it('reads off on the first render and on after the root has handshaken, with no remount', async () => {
    const host = app();
    host.install();
    const seen: boolean[] = [];
    function Probe() {
      const supported = useSupported(Haptic);
      seen.push(supported);
      return <p>{supported ? 'on' : 'off'}</p>;
    }
    await render(inRoot(<Probe />));
    expect(seen[0]).toBe(false);
    expect(seen.at(-1)).toBe(true);
    expect(container.textContent).toBe('on');
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('starts unsupported and turns supported without a reload when the host is injected 2 s late', async () => {
    const host = app({ hostDelayMs: 2_000 });
    host.install();
    await render(inRoot(<Probes />));
    expect(container.textContent).toBe('haptic:off map:off link:off');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_900);
    });
    expect(container.textContent).toBe('haptic:off map:off link:off');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(container.textContent).toBe('haptic:on map:on link:off');
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('stays unsupported in a plain browser', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(inRoot(<Probes />));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000);
    });
    expect(container.textContent).toBe('haptic:off map:off link:off');
  });
});

function HostProbes() {
  const inApp = useIsInApp();
  const info = useCapabilities();
  return (
    <p>
      {inApp ? 'in-app' : 'browser'} {info.inApp ? `protocol ${info.protocol} haptic ${info.capabilities.haptic}` : 'no info'}
    </p>
  );
}

const GATE = '스꾸버스 앱에서 열어 주세요';

describe('a host that arrives after the first render', () => {
  const blocking = (children: ReactElement) => (
    <MiniappRoot id="mukja" browser="block" dev={false}>
      {children}
    </MiniappRoot>
  );

  it('lifts the browser gate without a reload, and mounts the page under it', async () => {
    const host = app({ hostDelayMs: 2_000 });
    host.install();
    const mounted = vi.fn();
    function Page() {
      mounted();
      return <p>{useSupported(Haptic) ? 'haptic:on' : 'haptic:off'}</p>;
    }
    await render(blocking(<Page />));
    expect(container.textContent).toContain(GATE);
    expect(mounted).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_900);
    });
    expect(container.textContent).toContain(GATE);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(container.textContent).toBe('haptic:on');
    expect(mounted).toHaveBeenCalled();
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('keeps the gate up in a plain browser, past the ten seconds App.ready() waits', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(blocking(<p>page</p>));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    expect(container.textContent).toContain(GATE);
  });

  it('lifts the gate for a host that comes after App.ready() gave up and logged it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    await render(blocking(<p>page</p>));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });
    expect(warn).toHaveBeenCalledOnce();
    expect(container.textContent).toContain(GATE);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(container.textContent).toBe('page');
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('removes the development banner once the host is there', async () => {
    const host = app({ hostDelayMs: 2_000 });
    host.install();
    await render(
      <MiniappRoot id="mukja" dev>
        <p>page</p>
      </MiniappRoot>,
    );
    expect(container.textContent).toContain('dev: outside the app');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_100);
    });

    expect(container.textContent).toBe('page');
  });

  it('turns useIsInApp and useCapabilities from outside the app to inside it, with no remount', async () => {
    const host = app({ hostDelayMs: 2_000 });
    host.install();
    await render(inRoot(<HostProbes />));
    expect(container.textContent).toBe('browser no info');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_100);
    });

    expect(container.textContent).toBe('in-app protocol 3 haptic granted');
  });

  it('leaves a host that was there at the first render as it was: inside, with no second render for it', async () => {
    const host = app();
    host.install();
    const seen: string[] = [];
    function Probe() {
      seen.push(useIsInApp() ? 'in' : 'out');
      return null;
    }
    await render(inRoot(<Probe />));

    expect(new Set(seen)).toEqual(new Set(['in']));
  });
});

describe('MiniappRoot', () => {
  it('calls App.ready() in an effect after mount, not while it renders', async () => {
    const host = app();
    host.install();
    const ready = vi.spyOn(App, 'ready');
    const seenWhileRendering: boolean[] = [];
    function Spy() {
      seenWhileRendering.push(ready.mock.calls.length > 0);
      return null;
    }
    await render(inRoot(<Spy />));
    expect(seenWhileRendering.every((called) => !called)).toBe(true);
    expect(ready).toHaveBeenCalledOnce();
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('catches a failed handshake and logs it, instead of throwing it into React', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(inRoot(<p>page</p>));
    expect(warn).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });
    expect(container.textContent).toBe('page');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[1]).toMatchObject({ name: 'MiniappError', code: 'unsupported' });
  });

  it('logs a handshake the host could not take, and the page still renders', async () => {
    const host = app();
    host.install();
    (window as { ReactNativeWebView?: unknown }).ReactNativeWebView = {
      postMessage() {
        throw new Error('the web view is gone');
      },
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(inRoot(<p>page</p>));
    expect(container.textContent).toBe('page');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[1]).toMatchObject({ code: 'internal' });
  });
});

describe('MapButton', () => {
  it('renders nothing until the map can be opened, then a button that opens it', async () => {
    const host = app({ hostDelayMs: 2_000 });
    host.install();
    await render(inRoot(<MapButton place="event:42">Open the map</MapButton>));
    expect(container.querySelector('button')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_100);
    });
    const button = container.querySelector('button');
    expect(button?.textContent).toBe('Open the map');
    await act(async () => {
      button?.click();
    });
    expect(host.messages.at(-1)).toEqual({ method: 'map.openPlace', params: { place: 'event:42' } });
  });

  it('rounds its corners as the CTA button does, though it takes its height from a smaller size', async () => {
    const host = app();
    host.install();
    await render(
      inRoot(
        <>
          <MapButton place="event:42">Open the map</MapButton>
          <Button size="xlarge">Continue</Button>
        </>,
      ),
    );
    const radiusOf = (button: Element | undefined) => (button?.firstElementChild as HTMLElement | null | undefined)?.style.borderRadius;
    const [mapButton, cta] = container.querySelectorAll('button');

    expect(radiusOf(cta)).not.toBe('');
    expect(radiusOf(mapButton)).toBe(radiusOf(cta));
  });

  it('stays out of a page whose app does not serve the map', async () => {
    const host = app({ manifest: { capabilities: ['haptic'] } });
    host.install();
    await render(inRoot(<MapButton place="event:42">Open the map</MapButton>));
    expect(container.querySelector('button')).toBeNull();
    expect(host.methods()).toEqual(['app.ready']);
  });
});
