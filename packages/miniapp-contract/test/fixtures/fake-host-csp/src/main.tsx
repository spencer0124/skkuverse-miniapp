import { Ads, App, Backend } from '@skkuverse/miniapp';
import { createFakeHost } from '@skkuverse/miniapp/testing';

// A page that brings its own host: the fake host installs before the page asks for anything, and everything crosses
// as the app's JSON. The test serves it under `default-src 'self'`, which allows no `eval` and no inline script.
const host = createFakeHost({
  manifest: { id: 'csp', presentation: 'game', capabilities: ['backend', 'ads.rewarded'], backend: { kind: 'firebase', functions: ['echo'] } },
  handlers: {
    'backend.call': ({ data }) => data,
    'ads.showRewarded': () => ({ granted: true, rewardId: 'test-1' }),
  },
  adsAvailable: { revive: true },
});
host.install();

async function run() {
  await App.ready();
  const echoed = await Backend.call('echo', { a: 1 });
  const ad = await Ads.showRewarded({ placement: 'revive' });
  return { echoed, ad, available: Ads.isAvailable('revive'), posted: host.methods(), sent: host.log.flatMap((entry) => (entry.from === 'host' ? [entry.raw] : [])) };
}

run().then(
  (result) => document.documentElement.setAttribute('data-result', JSON.stringify(result)),
  (error: unknown) => document.documentElement.setAttribute('data-result', JSON.stringify({ error: String(error) })),
);
