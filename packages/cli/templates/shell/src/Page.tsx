import { useEffect } from 'react';
import { App, Haptic } from '@skkuverse/miniapp';

export default function Page() {
  // The first screen is drawn, so tell the app. Outside the app no host appears,
  // ready() rejects, and the page runs as it is.
  useEffect(() => {
    App.ready().catch(() => undefined);
  }, []);

  return (
    <main style={{ padding: 'calc(var(--sv-inset-top, 0px) + 16px) 16px calc(var(--sv-inset-bottom, 0px) + 16px)' }}>
      <h1>__ID__</h1>
      {/* A capability the manifest does not declare would reject here, so a page asks isSupported() first. */}
      <button type="button" onClick={() => Haptic.isSupported() && Haptic.impact('light')}>
        Tap
      </button>
    </main>
  );
}
