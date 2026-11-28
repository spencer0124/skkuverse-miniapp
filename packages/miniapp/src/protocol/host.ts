import type { Capability, CapabilityState, Presentation } from './capability';
import { MESSAGE_EVENT } from './events';
import { PROTOCOL_VERSION, type HostMessage } from './messages';
import { viewportCssVars, type Viewport } from './viewport';

/**
 * The object the app puts on `window.skkuverse` before the page's own script
 * runs. Its presence is what "inside the app" means.
 */
export interface HostGlobal {
  protocol: number;
  /** How this host presents the page. */
  presentation: Presentation;
  /** What this host says about each capability for this page. */
  capabilities: Readonly<Record<Capability, CapabilityState>>;
  /** The current viewport; a fresh copy each call. */
  getViewport(): Viewport;
  /**
   * App → page delivery. The app calls it through `injectJavaScript` with a
   * JSON-encoded `HostMessage`. It updates the viewport and the CSS variables on
   * `viewport.changed`, then dispatches `MESSAGE_EVENT` on `window` with the
   * message as `detail`.
   */
  receive(json: string): void;
}

const SCRIPT_UNSAFE = /[<>\/\u2028\u2029]/g;

/**
 * JSON for embedding in a script. `JSON.stringify` leaves `<`, `>` and `/`
 * as they are, so a value could close a `<script>` element the script sits
 * in, and U+2028 and U+2029, which older engines end a string literal on.
 * They only occur inside JSON strings, where a `\u` escape is the same value.
 */
function embed(value: unknown): string {
  return JSON.stringify(value).replace(SCRIPT_UNSAFE, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export interface HostBootstrapOptions {
  presentation: Presentation;
  /** `resolveCapabilities` builds it from the registry's manifest and what the host supports. */
  capabilities: Readonly<Record<Capability, CapabilityState>>;
  viewport: Viewport;
  /**
   * The origin the page must be on, such as `https://wave-run.game.skkuverse.com`.
   * When given, the script installs nothing in another origin's document or
   * in any frame but the top one. Required for a game host.
   */
  origin?: string;
}

/**
 * The script the app injects before content loads
 * (`injectedJavaScriptBeforeContentLoaded`). It defines `window.skkuverse` and
 * applies the viewport's CSS variables as early as the document allows, so a
 * page's first paint already has them.
 *
 * Built here rather than in the app so that what `receive` does, and which CSS
 * variables exist, is defined in exactly one place next to the types.
 *
 * With `origin`, the script does nothing unless it runs in the top window of
 * a document on exactly that origin. The app injects it again from
 * `onLoadEnd` into whatever document is loaded by then, and on Android a
 * subframe can receive it too, so without the gate a page the WebView reached
 * some other way would get a host that grants it methods. A game host must
 * pass it. Without it the script installs in any document, as the mini-app
 * shell has always called it, and the per-message origin check is the gate.
 */
export function hostBootstrapScript(options: HostBootstrapOptions): string {
  const varNames = Object.keys(viewportCssVars(options.viewport));
  const gate =
    options.origin === undefined
      ? ''
      : `\n  if (location.origin !== ${embed(options.origin)} || window.top !== window) return;`;
  return `(function () {${gate}
  if (window.skkuverse) return;
  var caps = Object.freeze(${embed(options.capabilities)});
  var vp = ${embed(options.viewport)};
  var names = ${embed(varNames)};
  function cssVars(v) {
    var out = {}, edges = ['top', 'bottom', 'left', 'right'];
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i], s = v.safeArea[e], c = v.contentSafeArea[e];
      out['--sv-safe-' + e] = s + 'px';
      out['--sv-content-' + e] = c + 'px';
      out['--sv-inset-' + e] = (s + c) + 'px';
    }
    return out;
  }
  function apply() {
    var root = document.documentElement;
    if (!root) return false;
    var vars = cssVars(vp);
    for (var i = 0; i < names.length; i++) root.style.setProperty(names[i], vars[names[i]]);
    root.setAttribute('data-sv-chrome', vp.chrome);
    return true;
  }
  if (!apply()) {
    var mo = new MutationObserver(function () { if (apply()) mo.disconnect(); });
    mo.observe(document, { childList: true });
  }
  var host = Object.freeze({
    protocol: ${PROTOCOL_VERSION},
    presentation: ${embed(options.presentation)},
    capabilities: caps,
    getViewport: function () { return JSON.parse(JSON.stringify(vp)); },
    receive: function (json) {
      var msg;
      try { msg = JSON.parse(json); } catch (e) { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.event === 'viewport.changed' && msg.data) { vp = msg.data; apply(); }
      window.dispatchEvent(new CustomEvent(${embed(MESSAGE_EVENT)}, { detail: msg }));
    }
  });
  Object.defineProperty(window, 'skkuverse', { value: host, writable: false, configurable: false });
})();
true;`;
}

/**
 * The script that delivers one message to the page (`injectJavaScript`). It
 * checks the page is still on `origin` first: the WebView may have navigated
 * since the request arrived, and a response must never reach another site.
 */
export function hostDeliverScript(origin: string, message: HostMessage): string {
  return `(function () {
  if (location.origin !== ${embed(origin)}) return;
  var host = window.skkuverse;
  if (host && typeof host.receive === 'function') host.receive(${embed(JSON.stringify(message))});
})();
true;`;
}
