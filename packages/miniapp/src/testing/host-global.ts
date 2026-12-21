import { MESSAGE_EVENT, viewportCssVars, type HostBootstrapOptions, type HostGlobal, type HostMessage, type Viewport } from '../protocol';
import { PROTOCOL_VERSION } from '../protocol/messages';

export interface HostDocument {
  documentElement: {
    style: { setProperty(name: string, value: string): void; getPropertyValue(name: string): string };
    setAttribute(name: string, value: string): void;
  } | null;
}

export type HostWindow = Window & { skkuverse?: HostGlobal };

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function installHostGlobalWithoutEval(win: HostWindow, doc: HostDocument, options: Omit<HostBootstrapOptions, 'origin'>): void {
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
