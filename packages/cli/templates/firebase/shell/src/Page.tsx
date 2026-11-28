import { useEffect, useState } from 'react';
import { App, Backend, Haptic } from '@skkuverse/miniapp';

export default function Page() {
  const [status, setStatus] = useState<'idle' | 'sent' | 'failed'>('idle');
  // A domain answers isSupported() only once ready() has resolved, so the page draws again then.
  const [live, setLive] = useState(false);

  // The first screen is drawn, so tell the app. Outside the app no host appears,
  // ready() rejects, and the page runs as it is.
  useEffect(() => {
    App.ready().then(() => setLive(true), () => undefined);
  }, []);

  // The app calls the callable for the page, so the page imports no Firebase SDK and holds no credential.
  async function send() {
    if (Haptic.isSupported()) Haptic.impact('light');
    try {
      await Backend.call('submit', { at: Date.now() });
      setStatus('sent');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <main style={{ padding: 'calc(var(--sv-inset-top, 0px) + 16px) 16px calc(var(--sv-inset-bottom, 0px) + 16px)' }}>
      <h1>__ID__</h1>
      <button type="button" disabled={!live || !Backend.isSupported()} onClick={() => void send()}>
        {status === 'idle' ? 'Send' : status === 'sent' ? 'Sent' : 'Try again'}
      </button>
    </main>
  );
}
