import { useEffect, useRef, useState } from 'react';

interface BackEntry {
  sdsBack: string;
}

// history.state outlives a reload, so each id carries a part random to this load: an entry an earlier load left never matches.
const thisLoad = Math.random().toString(36).slice(2);
let lastEntry = 0;

const isEntry = (state: unknown, id: string) => (state as Partial<BackEntry> | null)?.sdsBack === id;

export function useCloseOnBack(active: boolean, onClose: (() => void) | undefined): void {
  const [id] = useState(() => `${thisLoad}:${(lastEntry += 1)}`);
  const latest = useRef(onClose);
  const pushed = useRef(false);
  const listening = useRef(false);

  useEffect(() => {
    latest.current = onClose;
  });

  useEffect(() => {
    if (!active) return;
    const { history } = window;
    if (!pushed.current) {
      history.pushState({ sdsBack: id } satisfies BackEntry, '');
      pushed.current = true;
    }
    listening.current = true;
    const onPop = (event: PopStateEvent) => {
      if (isEntry(event.state, id)) return;
      pushed.current = false;
      latest.current?.();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      listening.current = false;
      queueMicrotask(() => {
        if (listening.current || !pushed.current) return;
        pushed.current = false;
        if (isEntry(history.state, id)) history.back();
      });
    };
  }, [active, id]);
}
