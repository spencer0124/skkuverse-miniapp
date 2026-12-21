import { useEffect, useRef, useState } from 'react';

interface BackEntry {
  sdsBack: string;
}

// history.state outlives a reload, so each id carries a part random to this load: an entry an earlier load left never matches.
const thisLoad = Math.random().toString(36).slice(2);
let lastEntry = 0;

const isEntry = (state: unknown, id: string) => (state as Partial<BackEntry> | null)?.sdsBack === id;

// A dialog that closes another way goes back off its own entry. The popstate that follows is no one's back press,
// whatever entry it lands on.
let ownTraversals = 0;
const ownPops = new WeakSet<Event>();
const isOwnPop = (event: Event) => {
  if (ownPops.has(event)) return true;
  if (ownTraversals === 0) return false;
  ownTraversals -= 1;
  ownPops.add(event);
  return true;
};
let consumingOwnPops = false;
const goBackOff = () => {
  if (!consumingOwnPops) {
    window.addEventListener('popstate', isOwnPop);
    consumingOwnPops = true;
  }
  ownTraversals += 1;
  window.history.back();
};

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
      if (isOwnPop(event) || isEntry(event.state, id)) return;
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
        if (isEntry(history.state, id)) goBackOff();
      });
    };
  }, [active, id]);
}
