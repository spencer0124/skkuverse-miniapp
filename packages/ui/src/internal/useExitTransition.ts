import { useEffect, useRef, useState } from 'react';

export function useExitTransition(
  open: boolean,
  durationMs: number,
  onEntered?: () => void,
  onExited?: () => void,
): boolean {
  const [mounted, setMounted] = useState(open);
  const callbacks = useRef({ onEntered, onExited });

  useEffect(() => {
    callbacks.current = { onEntered, onExited };
  });

  useEffect(() => {
    if (!open) return;
    setMounted(true);
    const id = setTimeout(() => callbacks.current.onEntered?.(), durationMs);
    return () => clearTimeout(id);
  }, [open, durationMs]);

  useEffect(() => {
    if (open || !mounted) return;
    const id = setTimeout(() => {
      setMounted(false);
      callbacks.current.onExited?.();
    }, durationMs);
    return () => clearTimeout(id);
  }, [open, mounted, durationMs]);

  return mounted;
}
