import { createFakeHost, type FakeHost, type FakeHostOptions } from '@skkuverse/miniapp/testing';

/** What the demo panel says when the page has no fake host to list messages for. */
export const NO_HOST_NOTE = 'No fake host is installed, so the panel lists nothing.';

/**
 * The fake host an example page runs on, installed before the page boots, as the app's bootstrap would. It stands in
 * only where no app is: `?host=none` leaves it out to show the page in a plain browser, and a page that already finds
 * `window.skkuverse` (the app, or the contract runner's host) is left to that host.
 */
export function installDemoHost(options: FakeHostOptions): FakeHost | null {
  if (new URLSearchParams(location.search).get('host') === 'none' || 'skkuverse' in window) return null;
  const host = createFakeHost(options);
  host.install();
  return host;
}
