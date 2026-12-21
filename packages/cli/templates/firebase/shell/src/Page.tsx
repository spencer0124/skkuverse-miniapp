import { useState } from 'react';
import { Backend, Haptic } from '@skkuverse/miniapp';
import { useSupported } from '@skkuverse/miniapp/react';

export default function Page() {
  const [status, setStatus] = useState<'idle' | 'sent' | 'failed'>('idle');
  const canSend = useSupported(Backend);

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
