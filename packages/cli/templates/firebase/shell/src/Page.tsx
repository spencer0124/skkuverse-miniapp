import { useState } from 'react';
import { Backend, Haptic } from '@skkuverse/miniapp';
import { useSupported } from '@skkuverse/miniapp/react';

export default function Page() {
  const [status, setStatus] = useState<'idle' | 'sent' | 'failed'>('idle');
  // MiniappRoot calls App.ready(). A domain answers isSupported() once it resolves, and this draws again then,
  // however late the app comes. Outside the app the button stays off.
  const canSend = useSupported(Backend);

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
      <button type="button" disabled={!canSend} onClick={() => void send()}>
        {status === 'idle' ? 'Send' : status === 'sent' ? 'Sent' : 'Try again'}
      </button>
    </main>
  );
}
