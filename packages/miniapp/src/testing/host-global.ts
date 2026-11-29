import { MESSAGE_EVENT, viewportCssVars, type HostBootstrapOptions, type HostGlobal, type HostMessage, type Viewport } from '../protocol';
import { PROTOCOL_VERSION } from '../protocol/messages';

/** The part of `document` the host writes to and reads back: `<html>`, or null before the document has one. */
export interface HostDocument {
  documentElement: {
    style: { setProperty(name: string, value: string): void; getPropertyValue(name: string): string };
    setAttribute(name: string, value: string): void;
  } | null;
}

/** A window the host can be defined on. `transport.ts` declares the same property on `Window`, which this entry does not import. */
export type HostWindow = Window & { skkuverse?: HostGlobal };

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Define `window.skkuverse` and the viewport's CSS variables by a call, where the app injects `hostBootstrapScript`
 * as a string.
 *
 * WHY: running that script means `eval` or `new Function`, which a page under `default-src 'self'` may not do, so a
 * fake host that ran it could never host a game under its production headers. This does what the script does, and
 * `test/fake-host-wire.test.ts` runs both against one scope and compares what each leaves behind. A change to the
 * script that this does not follow fails there.
 */
export function installHostGlobal(win: HostWindow, doc: HostDocument, options: Omit<HostBootstrapOptions, 'origin'>): void {
  if (win.skkuverse) return;
  let viewport: Viewport = copy(options.viewport);
  const apply = () => {
    const root = doc.documentElement;
    if (!root) return;
    for (const [name, value] of Object.entries(viewportCssVars(viewport))) root.style.setProperty(name, value);
    root.setAttribute('data-sv-chrome', viewport.chrome);
  };
  apply();
  const host: HostGlobal = Object.freeze({
    protocol: PROTOCOL_VERSION,
    presentation: options.presentation,
    capabilities: Object.freeze(copy(options.capabilities)),
    getViewport: () => copy(viewport),
    receive(json: string) {
      let message: unknown;
      try {
        message = JSON.parse(json);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object') return;
      const { event, data } = message as { event?: unknown; data?: unknown };
      if (event === 'viewport.changed' && data) {
        viewport = data as Viewport;
        apply();
      }
      win.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: message as HostMessage }));
    },
  });
  Object.defineProperty(win, 'skkuverse', { value: host, writable: false, configurable: false });
}
