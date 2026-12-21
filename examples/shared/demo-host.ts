import { createFakeHost, type FakeHost, type FakeHostOptions } from '@skkuverse/miniapp/testing';

export const NO_HOST_NOTE = 'No fake host is installed, so the panel lists nothing.';

export function installDemoHost(options: FakeHostOptions): FakeHost | null {
  if (new URLSearchParams(location.search).get('host') === 'none' || 'skkuverse' in window) return null;
  const host = createFakeHost(options);
  host.install();
  return host;
}
